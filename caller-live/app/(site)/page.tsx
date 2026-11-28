import Link from "next/link";
import {
  ArrowRightIcon,
  AudioLinesIcon,
  CaptionsIcon,
  LanguagesIcon,
  PresentationIcon,
  UsersIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { PageContainer } from "@/components/layout/page-container";
import { JoinCodeForm } from "@/components/call/join-code-form";
import { LANGUAGES } from "@/lib/languages";

const FEATURES = [
  {
    icon: AudioLinesIcon,
    title: "Speak any Indian language",
    description: "Mix in English and technical terms. Hinglish and Tanglish are fine.",
  },
  {
    icon: LanguagesIcon,
    title: "Hear it in yours",
    description: "Same language: the speaker's real voice. Different: read aloud for you.",
  },
  {
    icon: CaptionsIcon,
    title: "Read along",
    description: "Live subtitles in your language, one line per speaker.",
  },
];

export default function HomePage() {
  return (
    <PageContainer className="gap-12">
      <section className="flex flex-col items-center gap-5 pt-4 text-center sm:pt-10">
        <Badge variant="secondary">{LANGUAGES.length} languages, one call</Badge>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          No language left behind.
        </h1>
        <p className="max-w-xl text-lg text-pretty text-muted-foreground">
          Host live classes and trainings where everyone speaks their own
          language and hears every speaker in the language they chose.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PresentationIcon className="text-primary" aria-hidden />
              Host a call
            </CardTitle>
            <CardDescription>
              Sign in with Google, pick your language and share the link or a
              6-digit code.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1" />
          <CardFooter>
            <Link href="/dashboard" className={buttonVariants({ className: "w-full sm:w-auto" })}>
              Start hosting
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UsersIcon className="text-primary" aria-hidden />
              Join a call
            </CardTitle>
            <CardDescription>
              Enter the code from your host. No account needed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <JoinCodeForm />
          </CardContent>
        </Card>
      </section>

      <ItemGroup className="grid gap-3 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <Item key={title} variant="muted">
            <ItemMedia variant="icon">
              <Icon />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{title}</ItemTitle>
              <ItemDescription>{description}</ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </PageContainer>
  );
}
