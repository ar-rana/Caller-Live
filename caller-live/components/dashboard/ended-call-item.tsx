"use client";

import { DownloadIcon, FileTextIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { languageLabel } from "@/lib/languages";

/** An ended call in Recent calls. Opens a dialog with transcript downloads. */
export function EndedCallItem({
  id,
  title,
  details,
  transcripts,
}: {
  id: string;
  title: string;
  details: string;
  /** Languages that have transcript text, with their line counts. */
  transcripts: { code: string; lines: number }[];
}) {
  const href = `/api/calls/${id}/transcript`;
  return (
    <Dialog>
      <DialogTrigger render={<Item size="sm" render={<button type="button" />} className="w-full cursor-pointer text-left hover:bg-muted" />}>
        <ItemContent>
          <ItemTitle className="truncate">{title}</ItemTitle>
          <ItemDescription>{details}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Badge variant="secondary">Ended</Badge>
        </ItemActions>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{details}</DialogDescription>
        </DialogHeader>
        {transcripts.length ? (
          <ItemGroup>
            {transcripts.map(({ code, lines }) => (
              <Item key={code} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>{languageLabel(code)}</ItemTitle>
                  <ItemDescription>
                    {lines} {lines === 1 ? "line" : "lines"} spoken in this language
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <a href={`${href}?lang=${code}`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <DownloadIcon data-icon="inline-start" />
                    Download
                  </a>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileTextIcon />
              </EmptyMedia>
              <EmptyTitle>No transcript</EmptyTitle>
              <EmptyDescription>Nobody spoke while subtitles were running in this call.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {transcripts.length > 1 && (
          <DialogFooter>
            <a href={href} download className={buttonVariants()}>
              <DownloadIcon data-icon="inline-start" />
              Download all languages
            </a>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
