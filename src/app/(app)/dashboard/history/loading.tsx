"use client";

import { Card, CardBody, Skeleton } from "@heroui/react";

export default function HistoryLoading() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-44 rounded-lg" />
        <Skeleton className="h-4 w-64 max-w-full rounded-lg" />
      </div>

      {[0, 1].map((i) => (
        <Card key={i} className="border border-divider bg-content1 shadow-none">
          <CardBody className="gap-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex gap-2">
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-6 w-28 rounded-full" />
              </div>
              <Skeleton className="h-4 w-32 rounded-lg" />
            </div>
            <div className="flex flex-col gap-3 rounded-medium border border-divider p-4">
              <Skeleton className="h-4 w-28 rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                {[0, 1, 2, 3].map((j) => (
                  <Skeleton key={j} className="h-16 w-full rounded-medium" />
                ))}
              </div>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
