"use client";

import { useState } from "react";
import { InfoCircleOutlined } from "@ant-design/icons";
import { Card, Tooltip } from "antd";
import type { InspectorEmployer } from "@/features/employer/inspector/queries";
import { ScriptPanel } from "@/features/employer/inspector/script-panel";
import { SqlClientPanel } from "@/features/employer/inspector/sql-client-panel";
import { ValueSearchPanel } from "@/features/employer/inspector/value-search-panel";

const SCRIPT_HELP =
  "Scripts are database-wide and ignore the employer filter. The script opens formatted. Line numbers are the original module lines, and formatted lines that share a source line share that number. Violet names are input parameters, rose names are locals, cyan names are table aliases, amber values are numbers, and bold dark pink names are SQL Server built-ins such as CAST, STRING_AGG, and sp_help. Click a name to jump to its declaration. Object chips use the studio colors: blue tables, orange procedures, cyan functions, purple views. The list beside the script groups those objects and names. A table in that list shows each column’s type, length, nullability, and identity. Search filters those columns. Primary-key rows are amber and foreign-key rows are blue. View script opens a view, procedure, or function in another tab. Execute asks for parameters and shows the result in the same window. Compare loads the open procedure, function, view, or table from two environments and highlights the lines and words that differ. The list beside the diff jumps to each difference. Callers opens every procedure, function, and view that calls the current object. Nested calls opens every procedure, function, and view the current object calls, including nested calls. Amber tabs are callers and sky tabs are nested calls. Ctrl+Tab and Ctrl+Shift+Tab move between tabs. Ctrl+W closes the current tab.";

export function InspectorTabs({
  environment,
  routeEmployerId,
  employers,
  writesEnabled,
  initialTab,
  initialValue,
}: {
  environment: string;
  routeEmployerId: number;
  employers: InspectorEmployer[];
  writesEnabled: boolean;
  initialTab?: string;
  initialValue?: string;
}): React.JSX.Element {
  const [tab, setTab] = useState(
    initialTab === "value" || initialTab === "script" ? initialTab : "sql",
  );

  return (
    <Card
      activeTabKey={tab}
      tabList={[
        { key: "sql", label: "SQL Client" },
        { key: "value", label: "Find a value" },
        {
          key: "script",
          label: (
            <span className="inline-flex items-center gap-1">
              Object script
              <Tooltip
                title={SCRIPT_HELP}
                styles={{ root: { maxWidth: 440 }, container: { maxWidth: 440 } }}
              >
                <InfoCircleOutlined aria-label="About object scripts" />
              </Tooltip>
            </span>
          ),
        },
      ]}
      onTabChange={setTab}
    >
      <div className={tab === "sql" ? undefined : "hidden"}>
        <SqlClientPanel employerId={routeEmployerId} writesEnabled={writesEnabled} />
      </div>
      <div className={tab === "value" ? undefined : "hidden"}>
        <ValueSearchPanel
          routeEmployerId={routeEmployerId}
          employers={employers}
          initialValue={initialValue}
        />
      </div>
      <div className={tab === "script" ? undefined : "hidden"}>
        <ScriptPanel environment={environment} writesEnabled={writesEnabled} />
      </div>
    </Card>
  );
}
