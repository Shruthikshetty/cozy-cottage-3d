import TopBar from './ui/TopBar.tsx';
import CottageScene from './scene/CottageScene.tsx';
import NeedsHud from './ui/NeedsHud.tsx';
import LogsPanel from './ui/LogsPanel.tsx';

export default function App() {
  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100">
      <TopBar />
      <CottageScene />
      <NeedsHud />
      <LogsPanel />
    </div>
  );
}
