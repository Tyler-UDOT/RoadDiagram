/**
 * Serializes the exportable RoadMapSvg element into a clean standalone SVG file
 * preserving exact physical print dimensions (width="72in" height="24in") and
 * named <g id="layer-..."> groups for CAD / Illustrator / Inkscape editing.
 */
export function buildStandaloneSvgString(svgElement: SVGSVGElement): string {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  // Strip any interactive overlay if present
  const uiLayer = clone.querySelector('#interactive-ui-layer');
  if (uiLayer) uiLayer.remove();

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

  const serializer = new XMLSerializer();
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
}

export function downloadSvgFile(svgElement: SVGSVGElement, filename: string): void {
  const content = buildStandaloneSvgString(svgElement);
  const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
