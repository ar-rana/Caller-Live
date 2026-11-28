"use client";

import * as React from "react";
import { RadioIcon } from "lucide-react";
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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { LanguagePicker } from "@/components/language/language-picker";
import { MAX_PARTICIPANTS_CAP, MIN_PARTICIPANTS } from "@/lib/call-limits";
import { createCall } from "@/actions/calls";

const TITLE_MAX = 120;

type Errors = Partial<Record<"title" | "language", string>>;

export function CreateCallCard({ className }: { className?: string }) {
  const [title, setTitle] = React.useState("");
  const [language, setLanguage] = React.useState<string | null>(null);
  const [maxParticipants, setMaxParticipants] =
    React.useState(MAX_PARTICIPANTS_CAP);
  const [errors, setErrors] = React.useState<Errors>({});
  const [pending, startTransition] = React.useTransition();

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!title.trim()) found.title = "Give your call a title.";
    if (!language) found.language = "Pick the language you'll speak in.";
    setErrors(found);
    if (!language || found.title) return;

    startTransition(async () => {
      // Redirects to /live/{id} on success.
      const result = await createCall({ title: title.trim(), language, maxParticipants });
      if (result?.error) {
        toast.add({ type: "error", title: "Couldn't create the call", description: result.error });
      }
    });
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>New call</CardTitle>
        <CardDescription>
          You&apos;ll get a join link and a 6-digit code to share.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate className="contents">
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.title || undefined}>
              <FieldLabel htmlFor="call-title">Title</FieldLabel>
              <Input
                id="call-title"
                name="title"
                placeholder="e.g. Intro to Machine Learning"
                value={title}
                maxLength={TITLE_MAX}
                onChange={(event) => setTitle(event.target.value)}
                aria-invalid={!!errors.title || undefined}
              />
              {errors.title && <FieldError>{errors.title}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.language || undefined}>
              <FieldLabel htmlFor="call-language">
                Your speaking language
              </FieldLabel>
              <LanguagePicker
                id="call-language"
                name="language"
                value={language}
                onValueChange={setLanguage}
                aria-invalid={!!errors.language || undefined}
              />
              {errors.language ? (
                <FieldError>{errors.language}</FieldError>
              ) : (
                <FieldDescription>
                  Participants who pick this language hear your real voice.
                </FieldDescription>
              )}
            </Field>

            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="call-max">Max people</FieldLabel>
                <span className="text-sm font-medium tabular-nums">
                  {maxParticipants}
                </span>
              </div>
              <Slider
                id="call-max"
                min={MIN_PARTICIPANTS}
                max={MAX_PARTICIPANTS_CAP}
                step={1}
                value={maxParticipants}
                onValueChange={(value) => setMaxParticipants(value as number)}
              />
              <FieldDescription>
                Everyone in the call, including you.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RadioIcon data-icon="inline-start" />
            )}
            Create call
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
