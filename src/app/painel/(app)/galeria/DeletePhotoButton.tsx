"use client";

import { deletePhoto } from "./actions";

export function DeletePhotoButton({ id }: { id: string }) {
  return (
    <form action={deletePhoto} onSubmit={(e) => { if (!confirm("Apagar este trabalho do link?")) e.preventDefault(); }} className="ml-auto">
      <input type="hidden" name="id" value={id} />
      <button className="btn-danger px-3 py-1.5 text-xs">Apagar</button>
    </form>
  );
}
