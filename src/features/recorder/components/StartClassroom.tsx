"use client";

import { useEffect } from "react";

export function StartClassroom() {
  useEffect(() => {
    // The 3D module owns the stage DOM. Start only after React has hydrated it.
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/recorder-3d/app.js";
    script.onerror = () => {
      const status = document.getElementById("rc-load-text");
      if (status) status.textContent = "3D 자료를 불러오지 못했어요. 새로고침하거나 2D 운지법을 열어 주세요.";
    };
    document.body.appendChild(script);
    return () => { script.remove(); };
  }, []);
  return null;
}
