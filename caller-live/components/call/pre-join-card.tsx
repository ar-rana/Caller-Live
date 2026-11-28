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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { LanguagePicker } from "@/components/language/language-picker";

const NAME_MAX = 40;

export function PreJoinCard({
  callId,
  signedInName,
  className,
}: {
  callId: string;
  /** Present when the visitor is signed in; guests type a name. */
  signedInName: string | null;
  className?: string;
}) {
  const [name, setName] = React.useState(signedInName ?? "");
  const [language, setLanguage] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const canJoin = !!language && name.trim().length > 0 && !pending;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canJoin) return;
    setPending(true);
    // TODO(Block C): audio test ("Can you hear this?" in the chosen language),
    // then POST /api/calls/{id}/join -> caller-hub and connect to LiveKit.
    toast.add({
      type: "info",
      title: "Ready to join",
      description: "Joining needs caller-hub and LiveKit, which come next.",
    });
    setPending(false);
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Join call</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">
          {/* TODO(Block B): call title from caller-hub. */}
          <span className="truncate">Call {callId.slice(0, 8)}</span>
          <Badge variant="secondary">You join muted</Badge>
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
                maxLength={NAME_MAX}
                onChange={(event) => setName(event.target.value)}
              />
              {!signedInName && (
                <FieldDescription>Joining as a guest. No account needed.</FieldDescription>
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
                You&apos;ll hear and read everyone in this language, and speak in
                it too.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={!canJoin} className="w-full">
            {pending ? <Spinner data-icon="inline-start" /> : <LogInIcon data-icon="inline-start" />}
            Join
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
