"use client";

import { useState } from "react";

const START_HEIGHT = 160;
const MAX_HEIGHT = 480;

// Nothing in it may run or fetch: it is drawn from data a cell read, which could be anyone's words
const POLICY =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:\">";
const STYLE =
  "<style>body{margin:0;font:13px system-ui;color:#17101C;background:#fff}table{border-collapse:collapse}td,th{padding:4px 8px;text-align:left}</style>";

// What a cell drew as HTML, in a frame of its own. The frame is allowed the page's origin only so its height can be measured; scripts
// stay off, which is what keeps that safe.
export function NotebookHtml({ html, label }: { html: string; label: string }) {
  const [height, setHeight] = useState(START_HEIGHT);

  return (
    <iframe
      title={label}
      sandbox="allow-same-origin"
      srcDoc={`${POLICY}${STYLE}${html}`}
      onLoad={event => {
        const drawn =
          event.currentTarget.contentDocument?.documentElement.scrollHeight;
        if (drawn) setHeight(Math.min(drawn, MAX_HEIGHT));
      }}
      style={{ height }}
      className="w-full rounded-lg bg-white"
    />
  );
}
