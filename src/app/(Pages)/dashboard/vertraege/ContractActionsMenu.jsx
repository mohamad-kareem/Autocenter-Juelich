"use client";

import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Ellipsis, Loader2 } from "lucide-react";
import { cx } from "@/app/(components)/sales/ui";

export default function ContractActionsMenu({ actions, pending }) {
  return (
    <Menu>
      <MenuButton
        type="button"
        aria-label="Mehr Vertragsaktionen"
        title="Mehr Vertragsaktionen"
        disabled={pending}
        className="btn btn-secondary size-[34px] shrink-0 px-0 data-open:ring-1 data-open:ring-inset data-open:ring-slate-500"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Ellipsis className="size-5" aria-hidden="true" />}
      </MenuButton>
      <MenuItems
        anchor={{ to: "bottom end", gap: 6, padding: 8 }}
        modal={false}
        className="z-[65] w-44 rounded border border-line-strong bg-white p-1 shadow-float outline-none print:hidden"
      >
        {actions.map(({ label, icon: Icon, run, danger }) => (
          <MenuItem key={label}>
            <button
              type="button"
              onClick={run}
              className={cx(
                "flex w-full cursor-pointer items-center gap-2 rounded px-2.5 py-2 text-left text-[13px] font-medium outline-none",
                danger ? "text-rose-700 data-focus:bg-rose-50" : "text-ink data-focus:bg-canvas",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
