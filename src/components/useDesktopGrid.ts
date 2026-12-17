import { useEffect, useState } from "react";

function readGrid() {
  const ratio = window.devicePixelRatio || 1;
  return { ratio, pixelSize: Math.max(1, Math.round(ratio * 2)) / ratio };
}

export function useDesktopGrid() {
  const [grid, setGrid] = useState(readGrid);

  useEffect(() => {
    const density = matchMedia(`(resolution: ${grid.ratio}dppx)`);
    function updateGrid() {
      const next = readGrid();
      setGrid((current) => current.ratio === next.ratio ? current : next);
    }

    density.addEventListener("change", updateGrid);
    window.addEventListener("resize", updateGrid);
    return () => {
      density.removeEventListener("change", updateGrid);
      window.removeEventListener("resize", updateGrid);
    };
  }, [grid.ratio]);

  return grid.pixelSize;
}
