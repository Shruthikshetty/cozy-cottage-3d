import TopBar from './components/TopBar.tsx';
import CottageScene from './scene/CottageScene.tsx';
import NeedsHud from './components/NeedsHud.tsx';
import LogsPanel from './components/LogsPanel.tsx';

/**
 * Root layout combining the top bar, 3D cottage scene, bottom needs HUD,
 * and collapsible logs side panel.
 */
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
