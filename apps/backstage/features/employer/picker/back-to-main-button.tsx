"use client";

import { HomeOutlined } from "@ant-design/icons";
import { Button } from "antd";
import Link from "next/link";

export function BackToMainButton(): React.JSX.Element {
  return (
    <Link href="/">
      <Button icon={<HomeOutlined />}>Back to main app</Button>
    </Link>
  );
}
