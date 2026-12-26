import { Skeleton } from "@/components/ui/skeleton";

export function HomeSkeleton() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-24 md:px-8">
      <Skeleton className="h-7 w-56" />
      <Skeleton className="mt-4 h-[26rem] w-full" />
      <Skeleton className="mt-12 h-8 w-48" />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    </div>
  );
}
