"use client";

import * as React from "react";
import { HeadphonesIcon, LogInIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { LanguagePicker } from "@/components/language/language-picker";
import { joinCall } from "@/actions/calls";
import type { CallInfo } from "@/lib/hub";

export function PreJoinCard({
  call,
  signedInName,
  className,
}: {
  call: CallInfo;
  signedInName: string | null; // optional for guests
  className?: string;
}) {
  const [name, setName] = React.useState(signedInName ?? "");
  const [language, setLanguage] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const canJoin = !!language && name.trim().length > 0 && !pending;

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canJoin) return;
    startTransition(async () => {
      const result = await joinCall(call.id, { name: name.trim(), language });
      if ("error" in result) {
        toast.add({
          type: "error",
          title: "Couldn't join",
          description: result.error,
        });
        return;
      }
      // TODO(Block C): connect to LiveKit with result.livekit and show the call.
      toast.add({
        type: "success",
        title: "Joined",
        description: `You're in as ${result.role}.`,
      });
    });
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{call.title}</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <span>
            {call.participantCount} of {call.maxParticipants} in the call
          </span>
          <Badge variant="secondary">
            {call.startedAt ? "Live" : "Not started yet"}
          </Badge>
          <Badge variant="outline">You join muted</Badge>
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} className="contents">
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="join-name">Your name</FieldLabel>
              <Input
                id="join-name"
                name="name"
                autoComplete="name"
                placeholder="How others will see you"
                value={name}
                maxLength={40}
                onChange={(event) => setName(event.target.value)}
              />
              {!signedInName && (
                <FieldDescription>
                  Joining as a guest. No account needed.
                </FieldDescription>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="join-language">
                <HeadphonesIcon aria-hidden />
                Listen in
              </FieldLabel>
              <LanguagePicker
                id="join-language"
                name="language"
                value={language}
                onValueChange={setLanguage}
                placeholder="Choose your language"
              />
              <FieldDescription>
                You&apos;ll hear and read everyone in this language, and speak
                in it too.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={!canJoin} className="w-full">
            {pending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <LogInIcon data-icon="inline-start" />
            )}
            Join
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
