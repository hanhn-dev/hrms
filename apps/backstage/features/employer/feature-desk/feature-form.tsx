"use client";

import { useState } from "react";
import { Button, Input } from "antd";
import { useRouter } from "next/navigation";
import { featureDeskHref } from "@/features/employer/feature-desk/catalog";

export function FeatureDeskForm({
  employerId,
  slug,
  employee,
  table,
  pageSize,
  q,
}: {
  employerId: number;
  slug: string;
  employee: string | null;
  table: string | null;
  pageSize: number;
  q: string | null;
}): React.JSX.Element {
  const router = useRouter();
  const [value, setValue] = useState(employee ?? "");

  function go(nextEmployee: string | null): void {
    router.push(
      featureDeskHref(employerId, slug, {
        employee: nextEmployee,
        table,
        page: 1,
        pageSize,
        q,
      }),
    );
  }

  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        go(value.trim() || null);
      }}
    >
      <Input
        allowClear
        aria-label="Employment number"
        className="max-w-xs"
        placeholder="Employment number"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button htmlType="submit" type="primary">
        Filter
      </Button>
      {employee ? (
        <Button
          onClick={() => {
            setValue("");
            go(null);
          }}
        >
          Clear
        </Button>
      ) : null}
    </form>
  );
}
