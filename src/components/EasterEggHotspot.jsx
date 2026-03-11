export default function EasterEggHotspot({ onTrigger }) {
  return (
    <div
      className="hotspot"
      onClick={onTrigger}
      aria-label="secret hotspot"
      title=""
    />
  );
}