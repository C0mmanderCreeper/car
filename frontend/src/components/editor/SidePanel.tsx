"use client";

export function SidePanel() {
  // TODO: component palette + selected-component property editor
  return (
    <aside className="w-72 border-l p-3 text-sm">
      <h2 className="mb-2 font-semibold">Components</h2>
      <ul className="space-y-1 text-gray-700">
        <li>Text</li>
        <li>Image</li>
        <li>Video</li>
        <li>Audio</li>
        <li>Single choice</li>
        <li>Multiple choice</li>
        <li>Free text</li>
        <li>Timer</li>
        <li>Info</li>
      </ul>
    </aside>
  );
}
