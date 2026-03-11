export default function KamLogo() {
  const go = () => {
    window.location.href = "https://kmahin.co";
  };

  return (
    <button className="kamButton" onClick={go} aria-label="KAM logo link">
      <span className="kamText">KAM</span>
    </button>
  );
}