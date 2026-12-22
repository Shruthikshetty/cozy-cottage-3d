import React from 'react';
import TopBar from './ui/TopBar.jsx';
import CottageScene from './scene/CottageScene.jsx';
import NeedsHud from './ui/NeedsHud.jsx';

export default function App() {
  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100">
      <TopBar />
      <CottageScene />
      <NeedsHud />
    </div>
  );
}
