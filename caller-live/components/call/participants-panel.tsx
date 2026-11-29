"use client";

import * as React from "react";
import {
  useIsMuted,
  useIsSpeaking,
  useParticipantInfo,
  useParticipants,
  useRoomInfo,
} from "@livekit/components-react";
import { Track, type Participant } from "livekit-client";
import {
  MicIcon,
  MicOffIcon,
  MoreHorizontalIcon,
  ShieldIcon,
  UserXIcon,
  UsersIcon,
  VideoOffIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { muteAll, muteParticipant, removeParticipant, setSubHost, setUnmutePolicy } from "@/actions/moderator";
import { parseMetadata, type ParticipantMetadata, type Role, type RoomMetadata } from "@/lib/call-metadata";
import { initials } from "@/lib/format";
import { languageLabel } from "@/lib/languages";
import { cn } from "@/lib/utils";

// People list for everyone. The host and sub-hosts also get moderation controls;
// caller-hub re-checks every action.

export function ParticipantsPanel({ callId, role }: { callId: string; role: Role }) {
  const participants = useParticipants(); // the hidden hub isn't included
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" />}>
        <UsersIcon data-icon="inline-start" />
        People ({participants.length})
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>People</SheetTitle>
          <SheetDescription>{participants.length} in the call</SheetDescription>
        </SheetHeader>
        {role !== "participant" && <ModeratorControls callId={callId} />}
        <ItemGroup className="overflow-y-auto px-4 pb-4">
          {participants.map((p) => (
            <PersonRow key={p.identity} participant={p} callId={callId} myRole={role} />
          ))}
        </ItemGroup>
      </SheetContent>
    </Sheet>
  );
}

/** Shield badge for the host and sub-hosts. */
export function RoleBadge({ role }: { role?: Role }) {
  if (role !== "host" && role !== "subhost") return null;
  return (
    <Badge variant="secondary">
      <ShieldIcon data-icon="inline-start" />
      {role === "host" ? "Host" : "Sub-host"}
    </Badge>
  );
}

// Runs a moderator action and toasts the error or the success message.
function useAction() {
  const [pending, startTransition] = React.useTransition();
  function run<T>(action: () => Promise<T | { error: string }>, success: (result: T) => string) {
    startTransition(async () => {
      const result = await action();
      if (result && typeof result === "object" && "error" in result)
        toast.add({ type: "error", title: "Couldn't do that", description: result.error });
      else toast.add({ type: "success", title: success(result as T) });
    });
  }
  return [pending, run] as const;
}

function ModeratorControls({ callId }: { callId: string }) {
  const { metadata } = useRoomInfo();
  const allowUnmute = parseMetadata<RoomMetadata>(metadata).allowParticipantUnmute ?? true;
  const [pending, run] = useAction();

  return (
    <div className="flex flex-col gap-3 px-4">
      <Field orientation="horizontal">
        <FieldLabel htmlFor="allow-unmute">Allow participants to unmute</FieldLabel>
        <Switch
          id="allow-unmute"
          checked={allowUnmute}
          disabled={pending}
          onCheckedChange={(allow) =>
            run(() => setUnmutePolicy(callId, allow), () => (allow ? "Participants can unmute" : "Only moderators can speak"))
          }
        />
      </Field>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => run(() => muteAll(callId), (r) => (r.muted ? `Muted ${r.muted} people` : "Everyone is already muted"))}
      >
        <MicOffIcon data-icon="inline-start" />
        Mute all
      </Button>
    </div>
  );
}

function PersonRow({ participant, callId, myRole }: { participant: Participant; callId: string; myRole: Role }) {
  const { name, metadata } = useParticipantInfo({ participant });
  const { role = "participant", language } = parseMetadata<ParticipantMetadata>(metadata);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const cameraOff = useIsMuted({ participant, source: Track.Source.Camera });
  const speaking = useIsSpeaking(participant);
  const label = name || "Guest";
  // Same rule as the hub: nobody acts on the host, sub-hosts don't act on sub-hosts.
  const canAct =
    !participant.isLocal && myRole !== "participant" && role !== "host" && !(myRole === "subhost" && role === "subhost");

  return (
    <Item size="sm">
      <ItemMedia>
        <Avatar className={cn("size-8", speaking && "ring-2 ring-primary")}>
          <AvatarFallback>{initials(label)}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          <span className="truncate">
            {label}
            {participant.isLocal && " (you)"}
          </span>
          <RoleBadge role={role} />
        </ItemTitle>
        {language && <ItemDescription>{languageLabel(language)}</ItemDescription>}
      </ItemContent>
      <ItemActions>
        {micMuted ? (
          <MicOffIcon className="size-4 text-muted-foreground" aria-label="Muted" />
        ) : (
          <MicIcon className="size-4" aria-label="Unmuted" />
        )}
        {canAct && (
          <PersonMenu
            callId={callId}
            identity={participant.identity}
            name={label}
            role={role}
            myRole={myRole}
            micMuted={micMuted}
            cameraOff={cameraOff}
          />
        )}
      </ItemActions>
    </Item>
  );
}

function PersonMenu({
  callId,
  identity,
  name,
  role,
  myRole,
  micMuted,
  cameraOff,
}: {
  callId: string;
  identity: string;
  name: string;
  role: Role;
  myRole: Role;
  micMuted: boolean;
  cameraOff: boolean;
}) {
  const [pending, run] = useAction();
  const [confirmRemove, setConfirmRemove] = React.useState(false);
  const hasAccount = identity.startsWith("u:"); // guests can't be sub-hosts
  const isSubHost = role === "subhost";

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} disabled={pending} />}
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem
            disabled={micMuted}
            onClick={() => run(() => muteParticipant(callId, identity), () => `Muted ${name}`)}
          >
            <MicOffIcon />
            Mute
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={cameraOff}
            onClick={() => run(() => muteParticipant(callId, identity, "camera"), () => `Turned off ${name}'s camera`)}
          >
            <VideoOffIcon />
            Turn off camera
          </DropdownMenuItem>
          {myRole === "host" && (
            <DropdownMenuItem
              disabled={!hasAccount}
              onClick={() =>
                run(
                  () => setSubHost(callId, identity, !isSubHost),
                  () => (isSubHost ? `${name} is no longer a sub-host` : `${name} is now a sub-host`),
                )
              }
            >
              <ShieldIcon />
              {isSubHost ? "Remove as sub-host" : hasAccount ? "Make sub-host" : "Make sub-host (needs sign-in)"}
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={() => setConfirmRemove(true)}>
            <UserXIcon />
            Remove from call
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
    <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {name} from the call?</AlertDialogTitle>
          <AlertDialogDescription>They&apos;re disconnected right away and can&apos;t rejoin this call.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => run(() => removeParticipant(callId, identity), () => `Removed ${name}`)}
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
