"use client";

import { Image as ImageIcon, Settings, User, UserPlus } from "lucide-react";
import ProfileClient from "../profil/ProfileClient";
import RegisterForm from "../register/RegisterForm";
import HeroImagesClient from "../startseite/HeroImagesClient";

function Block({ id, icon: Icon, title, children }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-3">
      <h2 className="flex items-center gap-2 border-b border-[#b9bfc7] pb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#4f5863]">
        <Icon className="h-3.5 w-3.5" />
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function EinstellungenClient({ isAdmin, user }) {
  return (
    <div className="mx-auto max-w-[1280px] space-y-6">
      <div className="ind-plate flex items-center gap-3 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#a3aab3] bg-gradient-to-b from-[#f6f7f8] to-[#dde1e5] text-[#3e454e]">
          <Settings className="h-4 w-4" />
        </span>
        <h1 className="ind-title">Einstellungen</h1>
      </div>

      <Block id="profil" icon={User} title="Mein Profil">
        <ProfileClient initialUser={user} />
      </Block>

      {isAdmin ? (
        <>
          <Block id="benutzer" icon={UserPlus} title="Benutzer">
            <RegisterForm />
          </Block>
          <Block id="startseite" icon={ImageIcon} title="Startseiten-Bilder">
            <HeroImagesClient />
          </Block>
        </>
      ) : null}
    </div>
  );
}
