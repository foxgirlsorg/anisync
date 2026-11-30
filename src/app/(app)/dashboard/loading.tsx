"use client";

import { Card, CardBody, Skeleton } from "@heroui/react";

export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-56 rounded-lg" />
        <Skeleton className="h-4 w-80 max-w-full rounded-lg" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="border border-divider bg-content1 shadow-none">
            <CardBody className="gap-4 p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <Skeleton className="h-4 w-28 rounded-lg" />
              </div>
              <Skeleton className="h-6 w-40 rounded-full" />
              <Skeleton className="h-10 w-full rounded-medium" />
            </CardBody>
          </Card>
        ))}
      </div>

      <Card className="border border-divider bg-content1 shadow-none">
        <CardBody className="gap-4 p-5">
          <Skeleton className="h-5 w-32 rounded-lg" />
          <Skeleton className="h-4 w-64 max-w-full rounded-lg" />
          <Skeleton className="h-10 w-40 rounded-medium" />
        </CardBody>
      </Card>
    </div>
  );
}
