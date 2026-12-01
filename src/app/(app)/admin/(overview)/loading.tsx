"use client";

import { Card, CardBody, Skeleton } from "@heroui/react";

export default function AdminLoading() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-28 rounded-lg" />
        <Skeleton className="h-4 w-64 max-w-full rounded-lg" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="border border-divider bg-content1 shadow-none">
            <CardBody className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-20 rounded-lg" />
                <Skeleton className="h-9 w-9 rounded-lg" />
              </div>
              <Skeleton className="h-7 w-16 rounded-lg" />
              <Skeleton className="h-3 w-28 rounded-lg" />
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i} className="border border-divider bg-content1 shadow-none">
            <CardBody className="flex flex-col gap-4 p-5">
              <Skeleton className="h-5 w-36 rounded-lg" />
              <Skeleton className="h-40 w-full rounded-medium" />
            </CardBody>
          </Card>
        ))}
      </div>

      <Card className="border border-divider bg-content1 shadow-none">
        <CardBody className="flex flex-col gap-4 p-5">
          <Skeleton className="h-5 w-32 rounded-lg" />
          <Skeleton className="h-10 w-full rounded-medium" />
          <Skeleton className="h-10 w-full rounded-medium" />
        </CardBody>
      </Card>
    </div>
  );
}
