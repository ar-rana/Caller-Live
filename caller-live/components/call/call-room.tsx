"use client";

import * as React from "react";
import {
  AudioTrack,
  isTrackReference,
  LiveKitRoom,
  useAudioPlayback,
  useDataChannel,
  useIsMuted,
  useIsSpeaking,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useParticipantInfo,
  useRoomContext,
  useRoomInfo,
  useTrackToggle,
  useTracks,
  VideoTrack,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { DisconnectReason, Track } from "livekit-client";
import {
  CaptionsOffIcon,
  ClockIcon,
  CopyIcon,
  DoorOpenIcon,
  LinkIcon,
  LogOutIcon,
  MicIcon,
  MicOffIcon,
  MonitorUpIcon,
  PhoneOffIcon,
  PlayIcon,
  Volume2Icon,
  VideoIcon,
  VideoOffIcon,
  type LucideIcon,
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  ParticipantsPanel,
  RoleBadge,
} from "@/components/call/participants-panel";
import { Subtitles } from "@/components/call/subtitles";
import { endCall, startCall } from "@/actions/calls";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  isHub,
  parseMetadata,
  type ParticipantMetadata,
  type RoomMetadata,
} from "@/lib/call-metadata";
import { initials } from "@/lib/format";
import type { CallSummary, JoinResult } from "@/lib/hub";
import { languageLabel } from "@/lib/languages";
import { cn } from "@/lib/utils";

// Live call screen. autoSubscribe is off: caller-hub decides what we receive (docs/livekit.md).

export function CallRoom({
  join,
  onLeft,
  onEnded,
  onRemoved,
}: {
  join: JoinResult;
  onLeft: () => void;
  onEnded: (summary?: CallSummary) => void;
  onRemoved: () => void;
}) {
  return (
    <LiveKitRoom
      serverUrl={join.livekit.url}
      token={join.livekit.token}
      audio={false} // everyone joins muted
      video={false}
      connectOptions={{ autoSubscribe: false }}
      onDisconnected={(reason) => {
        if (reason === DisconnectReason.ROOM_DELETED) onEnded();
        else if (reason === DisconnectReason.PARTICIPANT_REMOVED) onRemoved();
        else onLeft();
      }}
      onError={(error) =>
        toast.add({
          type: "error",
          title: "Call connection problem",
          description: error.message,
        })
      }
      className="flex w-full flex-1 flex-col gap-4"
    >
      <CallStage join={join} onEnded={onEnded} />
      <CallAudio />
    </LiveKitRoom>
  );
}

// Plays remote audio that has arrived. RoomAudioRenderer skipped tracks that
// existed before we joined (autoSubscribe off), so late joiners heard nothing.
// Includes the hub's translated voice for our language.
function CallAudio() {
  const tracks = useTracks(
    [Track.Source.Microphone, Track.Source.ScreenShareAudio],
    { onlySubscribed: false },
  );
  return tracks
    .filter(
      (trackRef) => !trackRef.participant.isLocal && trackRef.publication.track,
    )
    .map((trackRef) => (
      <AudioTrack key={trackRef.publication.trackSid} trackRef={trackRef} />
    ));
}

function CallStage({
  join,
  onEnded,
}: {
  join: JoinResult;
  onEnded: (summary?: CallSummary) => void;
}) {
  // startedAt comes from room metadata (set by the hub on Start), else the join response.
  const { metadata: roomMetadata } = useRoomInfo();
  const room = parseMetadata<RoomMetadata>(roomMetadata);
  const [localStartedAt, setStartedAt] = React.useState(join.call.startedAt);
  const startedAt = room.startedAt ?? localStartedAt;
  const { localParticipant } = useLocalParticipant();
  // Role and language from our metadata, so a new sub-host gets controls right away.
  // useParticipantInfo re-renders on metadata changes; useLocalParticipant doesn't.
  const { metadata } = useParticipantInfo({ participant: localParticipant });
  const me = parseMetadata<ParticipantMetadata>(metadata);
  const role = me.role ?? join.role;
  const language = me.language ?? null;
  const canSpeak =
    role !== "participant" || room.allowParticipantUnmute !== false;

  // Keep-alive while this call is open: for ACS
  React.useEffect(() => {
    if (role === "participant") return;
    const timer = setInterval(
      () => void fetch("/api/hub/health").catch(() => {}),
      55_000,
    );
    return () => clearInterval(timer);
  }, [role]);

  useDataChannel("moderation_notice", (message) => {
    const { message: text } = JSON.parse(
      new TextDecoder().decode(message.payload),
    ) as { message: string };
    toast.add({ type: "info", title: text });
  });

  // Participants wait until the host starts; host and sub-hosts see the room.
  const waiting = !startedAt && role === "participant";

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="truncate text-lg font-semibold">{join.call.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={startedAt ? "default" : "secondary"}>
              {startedAt ? "Live" : "Waiting room"}
            </Badge>
            <RoleBadge role={role} />
            {language && <span>Listening in {languageLabel(language)}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ShareCall callId={join.call.id} code={join.call.joinCode} />
          <ParticipantsPanel callId={join.call.id} role={role} />
          {role === "host" && (
            <HostControls
              callId={join.call.id}
              started={!!startedAt}
              onStarted={setStartedAt}
              onEnded={onEnded}
            />
          )}
        </div>
      </header>

      <AudioPlaybackAlert />
      {room.sttIssue && (
        <Alert variant="destructive">
          <CaptionsOffIcon />
          <AlertTitle>Subtitles and translation are paused</AlertTitle>
          <AlertDescription>{room.sttIssue}</AlertDescription>
        </Alert>
      )}

      {!startedAt && role !== "participant" && (
        <Alert>
          <DoorOpenIcon />
          <AlertTitle>Waiting room</AlertTitle>
          <AlertDescription>
            {role === "host"
              ? "Participants wait in the lobby until you press Start. Check your mic and camera first."
              : "Participants wait in the lobby until the host presses Start."}
          </AlertDescription>
        </Alert>
      )}

      <WaitingRoomFrame active={!startedAt}>
        {waiting ? (
          <Empty className="flex-1 border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ClockIcon />
              </EmptyMedia>
              <EmptyTitle>Waiting for the host</EmptyTitle>
              <EmptyDescription>
                You&apos;re connected. The call begins as soon as the host taps
                Start.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <ParticipantGrid />
            <Subtitles />
          </>
        )}
      </WaitingRoomFrame>

      <ControlBar canSpeak={canSpeak} />
    </>
  );
}

function HostControls({
  callId,
  started,
  onStarted,
  onEnded,
}: {
  callId: string;
  started: boolean;
  onStarted: (startedAt: string) => void;
  onEnded: (summary?: CallSummary) => void;
}) {
  const [pending, startTransition] = React.useTransition();

  function start() {
    startTransition(async () => {
      const result = await startCall(callId);
      if ("error" in result)
        toast.add({
          type: "error",
          title: "Couldn't start",
          description: result.error,
        });
      else onStarted(result.startedAt!);
    });
  }

  function end() {
    startTransition(async () => {
      const result = await endCall(callId);
      if ("error" in result)
        toast.add({
          type: "error",
          title: "Couldn't end the call",
          description: result.error,
        });
      else onEnded(result);
    });
  }

  return (
    <div className="flex gap-2">
      {!started && (
        <Button onClick={start} disabled={pending}>
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <PlayIcon data-icon="inline-start" />
          )}
          Start
        </Button>
      )}
      <AlertDialog>
        <AlertDialogTrigger
          render={<Button variant="destructive" disabled={pending} />}
        >
          <PhoneOffIcon data-icon="inline-start" />
          End call
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End the call for everyone?</AlertDialogTitle>
            <AlertDialogDescription>
              Everyone is disconnected and the call can&apos;t be rejoined.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={end}>
              End call
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/**
 * Before Start: a dashed, tinted frame with a "Waiting room" watermark, so the
 * waiting room can't be mistaken for the live call.
 */
function WaitingRoomFrame({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  if (!active) return children;
  return (
    <div className="relative flex flex-1 flex-col gap-4 overflow-hidden rounded-2xl border-2 border-dashed bg-muted/40 p-4">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 flex -rotate-12 items-center justify-center text-6xl font-black tracking-widest text-muted-foreground/15 uppercase select-none sm:text-8xl"
      >
        Waiting room
      </span>
      <div className="relative flex flex-1 flex-col gap-4">{children}</div>
    </div>
  );
}

/** The 6-digit code and the link, each copied with one click, to invite people. */
function ShareCall({ callId, code }: { callId: string; code: string }) {
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.add({ type: "success", title: `${what} copied` });
    } catch {
      toast.add({
        type: "error",
        title: `Couldn't copy the ${what.toLowerCase()}`,
      });
    }
  }
  return (
    <ButtonGroup>
      <Button
        variant="outline"
        onClick={() => copy(code, "Code")}
        aria-label={`Copy join code ${code}`}
      >
        <CopyIcon data-icon="inline-start" />
        <span className="font-mono tabular-nums">
          {code.slice(0, 3)} {code.slice(3)}
        </span>
      </Button>
      <Button
        variant="outline"
        onClick={() => copy(`${location.origin}/live/${callId}`, "Link")}
      >
        <LinkIcon data-icon="inline-start" />
        Copy link
      </Button>
    </ButtonGroup>
  );
}

/** Browsers block audio until the user interacts; this unblocks it. */
function AudioPlaybackAlert() {
  const { canPlayAudio, startAudio } = useAudioPlayback();
  if (canPlayAudio) return null;
  return (
    <Alert>
      <Volume2Icon />
      <AlertTitle>Sound is off</AlertTitle>
      <AlertDescription>
        Your browser needs a click before it can play the call audio.
      </AlertDescription>
      <AlertAction>
        <Button size="sm" onClick={() => void startAudio()}>
          Turn on sound
        </Button>
      </AlertAction>
    </Alert>
  );
}

function ParticipantGrid() {
  // onlySubscribed: false so everyone gets a tile before their video arrives.
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  return (
    <div className="grid flex-1 content-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tracks
        .filter((trackRef) => !isHub(trackRef.participant))
        .map((trackRef) => (
          <ParticipantTile
            key={`${trackRef.participant.identity}:${trackRef.source}`}
            trackRef={trackRef}
          />
        ))}
    </div>
  );
}

function ParticipantTile({
  trackRef,
}: {
  trackRef: TrackReferenceOrPlaceholder;
}) {
  const { participant } = trackRef;
  const { name, metadata } = useParticipantInfo({ participant });
  const speaking = useIsSpeaking(participant);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const { role, language } = parseMetadata<ParticipantMetadata>(metadata);
  const showVideo =
    isTrackReference(trackRef) &&
    !!trackRef.publication.track &&
    !trackRef.publication.isMuted;
  const label = name || "Guest";

  return (
    <div
      className={cn(
        "relative aspect-video overflow-hidden rounded-xl border bg-muted",
        speaking && "ring-2 ring-primary",
      )}
    >
      {showVideo ? (
        <VideoTrack
          trackRef={trackRef}
          className={cn(
            "size-full",
            trackRef.source === Track.Source.ScreenShare
              ? "object-contain"
              : "object-cover",
          )}
        />
      ) : (
        <div className="flex size-full items-center justify-center">
          <Avatar className="size-16">
            <AvatarFallback>{initials(label)}</AvatarFallback>
          </Avatar>
        </div>
      )}
      <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">
          {micMuted ? <MicOffIcon /> : <MicIcon />}
          <span className="max-w-32 truncate">
            {label}
            {participant.isLocal && " (you)"}
            {trackRef.source === Track.Source.ScreenShare && " · screen"}
          </span>
        </Badge>
        {language && (
          <Badge variant="outline" className="bg-background/80">
            {languageLabel(language)}
          </Badge>
        )}
        <RoleBadge role={role} />
      </div>
    </div>
  );
}

function ControlBar({ canSpeak }: { canSpeak: boolean }) {
  const room = useRoomContext();
  const permissions = useLocalParticipantPermissions();
  const canPublish = permissions?.canPublish ?? false;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t pt-4">
      {canPublish && (
        <>
          <MediaToggle
            source={Track.Source.Microphone}
            label="microphone"
            onIcon={MicIcon}
            offIcon={MicOffIcon}
            disabled={!canSpeak}
          />
          <MediaToggle
            source={Track.Source.Camera}
            label="camera"
            onIcon={VideoIcon}
            offIcon={VideoOffIcon}
          />
          <MediaToggle
            source={Track.Source.ScreenShare}
            label="screen share"
            onIcon={MonitorUpIcon}
            offIcon={MonitorUpIcon}
          />
        </>
      )}
      {!canSpeak && (
        <span className="text-sm text-muted-foreground">
          The host turned off unmuting
        </span>
      )}
      <Button variant="outline" onClick={() => void room.disconnect()}>
        <LogOutIcon data-icon="inline-start" />
        Leave
      </Button>
    </div>
  );
}

function MediaToggle({
  source,
  label,
  onIcon: OnIcon,
  offIcon: OffIcon,
  disabled = false,
}: {
  source:
    | Track.Source.Microphone
    | Track.Source.Camera
    | Track.Source.ScreenShare;
  label: string;
  onIcon: LucideIcon;
  offIcon: LucideIcon;
  disabled?: boolean;
}) {
  const { toggle, enabled, pending } = useTrackToggle({
    source,
    onDeviceError: (error) =>
      toast.add({
        type: "error",
        title: `Couldn't use your ${label}`,
        description: error.message,
      }),
  });
  return (
    <Button
      variant={enabled ? "default" : "outline"}
      size="icon"
      aria-label={`${enabled ? "Turn off" : "Turn on"} ${label}`}
      aria-pressed={enabled}
      disabled={pending || (disabled && !enabled)} // a live mic can still be turned off
      onClick={() => void toggle()}
    >
      {enabled ? <OnIcon /> : <OffIcon />}
    </Button>
  );
}
