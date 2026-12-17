import { useEffect, useState, type CSSProperties } from "react";
import sprites from "../assets/desktop-pets.png";
import { desktopStorage } from "./desktopStorage";

export const species = ["Cat", "Dog", "Rabbit", "Fox", "Frog", "Duck", "Turtle", "Raccoon", "Hedgehog", "Capybara"] as const;
export const petWidth = 24;
export const petHeight = 20;
export type Species = (typeof species)[number];
export type Pet = { id: string; species: Species; name: string };
export type Toy = "ball" | "treat";

function isSpecies(value: unknown): value is Species {
  return species.some((item) => item === value);
}

export function useDesktopPets() {
  const [pets, setPets] = useState<Pet[]>(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(desktopStorage.pets) ?? "[]");
      if (!Array.isArray(data)) return [];
      const unique = new Map<string, Pet>();
      for (const pet of data) {
        if (pet && typeof pet.id === "string" && typeof pet.name === "string" &&
            pet.name.trim() && isSpecies(pet.species)) {
          unique.set(pet.id, { id: pet.id, name: pet.name.trim().slice(0, 24), species: pet.species });
        }
      }
      return Array.from(unique.values());
    } catch {
      return [];
    }
  });
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(desktopStorage.pets, JSON.stringify(pets));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [pets]);

  function add(name: string, type: Species) {
    const pet = { id: crypto.randomUUID(), name, species: type };
    setPets((current) => [...current, pet]);
    return pet.id;
  }

  function remove(id: string) {
    setPets((current) => current.filter((pet) => pet.id !== id));
  }

  return { pets, saved, add, remove };
}

export function PetSprite({ type }: { type: Species }) {
  return (
    <span
      aria-hidden="true"
      className="pet-sprite pixel"
      style={{ backgroundImage: `url("${sprites}")`, "--pet-row": species.indexOf(type) } as CSSProperties}
    />
  );
}
