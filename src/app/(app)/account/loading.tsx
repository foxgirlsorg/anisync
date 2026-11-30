"use client";

import { Card, CardBody, Skeleton } from "@heroui/react";

export default function AccountLoading() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-32 rounded-lg" />
        <Skeleton className="h-4 w-64 max-w-full rounded-lg" />
      </div>

      {[0, 1, 2].map((i) => (
        <Card key={i} className="border border-divider bg-content1 shadow-none">
          <CardBody className="gap-4 p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-4 w-32 rounded-lg" />
            </div>
            <Skeleton className="h-12 w-full rounded-medium" />
            <Skeleton className="h-12 w-full rounded-medium" />
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
