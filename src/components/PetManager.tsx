import { DesktopScrollArea } from "./DesktopScrollArea";
import { useState, type FormEvent } from "react";
import { PetSprite, species, type Pet, type Species, type Toy } from "./desktopPets";

type PetManagerProps = {
  pets: Pet[];
  saved: boolean;
  onAdd: (name: string, type: Species) => string;
  onRemove: (id: string) => void;
  onPet: (id: string) => void;
  onThrow: (id: string, toy: Toy) => void;
  onToss: (id: string) => void;
};

export function PetManager({ pets, saved, onAdd, onRemove, onPet, onThrow, onToss }: PetManagerProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<Species>(species[0]);
  const [selectedId, setSelectedId] = useState("");
  const selected = pets.find((pet) => pet.id === selectedId) ?? pets[0];

  function addPet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSelectedId(onAdd(trimmed, type));
    setName("");
  }

  return (
    <DesktopScrollArea className="window__body pet-manager">
      <form className="pet-manager__form" onSubmit={addPet}>
        <label className="pet-manager__field">
          Animal
          <select value={type} onChange={(event) => {
            const option = species.find((item) => item === event.target.value);
            if (option) setType(option);
          }}>
            {species.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="pet-manager__field">
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} required />
        </label>
        <button className="btn" type="submit" disabled={!name.trim()}>Add pet</button>
      </form>

      {selected && (
        <div className="pet-manager__controls">
          <div className="pet-manager__choice">
            <PetSprite type={selected.species} />
            <label className="pet-manager__field">
              Your pets
              <select value={selected.id} onChange={(event) => setSelectedId(event.target.value)}>
                {pets.map((pet) => <option key={pet.id} value={pet.id}>{pet.name} ({pet.species})</option>)}
              </select>
            </label>
          </div>
          <div className="pet-manager__actions">
            <button className="btn" type="button" onClick={() => onPet(selected.id)}>Pet</button>
            <button className="btn" type="button" onClick={() => onThrow(selected.id, "treat")}>Toss treat</button>
            <button className="btn" type="button" onClick={() => onThrow(selected.id, "ball")}>Throw ball</button>
            <button className="btn" type="button" onClick={() => onToss(selected.id)}>Toss pet</button>
            <button className="btn pet-manager__remove" type="button" onClick={() => onRemove(selected.id)}>Remove pet</button>
          </div>
          <p className="pet-manager__hint">Tap a pet to pet it. Drag and release to toss it. Drag balls and treats to move them.</p>
        </div>
      )}
      {!saved && <p role="alert">Browser storage is unavailable. Pets will only stay for this visit.</p>}
    </DesktopScrollArea>
  );
}
