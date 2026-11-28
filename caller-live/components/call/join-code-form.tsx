"use client";

import * as React from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

const CODE_LENGTH = 6;

export function JoinCodeForm() {
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const complete = code.length === CODE_LENGTH;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!complete) return;
    setPending(true);
    // TODO(Block B): resolve the code via Next -> caller-hub, then
    // router.push(`/live/${id}`).
    toast.add({
      type: "info",
      title: "Almost there",
      description: "Joining by code needs caller-hub, which comes next.",
    });
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="join-code">Call code</FieldLabel>
          <InputOTP
            id="join-code"
            maxLength={CODE_LENGTH}
            pattern={REGEXP_ONLY_DIGITS}
            inputMode="numeric"
            value={code}
            onChange={setCode}
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
            </InputOTPGroup>
            <InputOTPSeparator />
            <InputOTPGroup>
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </Field>
        <Field orientation="horizontal">
          <Button type="submit" disabled={!complete || pending}>
            {pending && <Spinner data-icon="inline-start" />}
            Continue
            {!pending && <ArrowRightIcon data-icon="inline-end" />}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
