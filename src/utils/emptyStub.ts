// Empty stub for unused optional jsPDF peers (html2canvas) — RoadCraft uses its own SVG->Canvas rasterizer.
export default function noopStub(): Promise<never> {
  return Promise.reject(new Error('html2canvas is not bundled; use built-in SVG canvas rasterizer.'));
}
