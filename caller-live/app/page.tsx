import { Carousel } from "@/components/ui/carousel";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <Carousel className="bg-white h-20 w-20 flex items-center justify-center text-black">
        Hello
      </Carousel>
    </div>
  );
}
