"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { id: string };

/** Campo de senha com a caixinha "Mostrar senha" embaixo. */
export function PasswordInput({ className = "input", ...props }: Props) {
  const [show, setShow] = useState(false);
  return (
    <>
      <input {...props} className={className} type={show ? "text" : "password"} />
      <label className="mt-2 flex w-fit cursor-pointer select-none items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          className="h-4 w-4 accent-coral"
          checked={show}
          onChange={(e) => setShow(e.target.checked)}
        />
        Mostrar senha
      </label>
    </>
  );
}
