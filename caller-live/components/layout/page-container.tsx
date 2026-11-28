import { cn } from "@/lib/utils";

export function PageContainer({
  className,
  ...props
}: React.ComponentProps<"main">) {
  return (
    <main
      className={cn("mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8 sm:py-12", className)}
      {...props}
    />
  );
}
