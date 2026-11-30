"use client";

import { Card, CardBody, Skeleton } from "@heroui/react";

export default function SyncLoading() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-48 rounded-lg" />
        <Skeleton className="h-4 w-72 max-w-full rounded-lg" />
      </div>

      <Card className="border border-divider bg-content1 shadow-none">
        <CardBody className="gap-4 p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-4 w-40 rounded-lg" />
          </div>
          <Skeleton className="h-12 w-full rounded-medium" />
          <Skeleton className="h-12 w-full rounded-medium" />
          <Skeleton className="h-14 w-full rounded-medium" />
        </CardBody>
      </Card>

      <Card className="border border-divider bg-content1 shadow-none">
        <CardBody className="gap-4 p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-4 w-32 rounded-lg" />
          </div>
          <Skeleton className="h-16 w-full rounded-medium" />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded-medium" />
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
