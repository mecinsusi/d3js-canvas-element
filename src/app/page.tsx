"use client";

import ScatterCanvas from "@/component/scatterPlot";
import jsonData from "../data/data.json";
import { useEffect, useState } from "react";

export default function Home() {
  const [logKeys, setLogKeys] = useState<string[]>([]);

  useEffect(() => {
    console.log("jsonData:", jsonData); // Apakah ada .data?
    console.log("jsonData.data:", jsonData.data); // Apakah ini array berisi objek?

    const firstRow = jsonData.data[0];
    const keys = Object.keys(firstRow).filter((key) => key !== "tvdss");
    setLogKeys(keys);
  }, []);

  return (
    <main className="p-4 space-y-4">
      {logKeys.length > 0 && (
        <ScatterCanvas data={jsonData.data} logKeys={logKeys} />
      )}
    </main>
  );
}
