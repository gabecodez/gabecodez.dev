import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";
import { PetSprite, petHeight, petWidth, type Pet, type Toy } from "./desktopPets";

type Walker = {
  pet: Pet;
  x: number;
  lift: number;
  vx: number;
  vy: number;
  direction: number;
  phase: number;
  reaction: string;
  happyUntil: number;
};

type Toss = {
  owner: string;
  kind: Toy;
  start: number;
  target: number;
  x: number;
  lift: number;
  age: number;
  returning: boolean;
};

type Grab = {
  id: string;
  pointer: number;
  startX: number;
  startY: number;
  initialX: number;
  initialLift: number;
  lastX: number;
  lastY: number;
  time: number;
  vx: number;
  vy: number;
  moved: boolean;
};

export type PetYardHandle = {
  pet: (id: string) => void;
  toss: (id: string, kind: Toy) => void;
  tossPet: (id: string) => void;
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function PetYard({ pets, pixelSize, motion, ref }: {
  pets: Pet[];
  pixelSize: number;
  motion: boolean;
  ref: Ref<PetYardHandle>;
}) {
  const yardRef = useRef<HTMLElement>(null);
  const toyRef = useRef<HTMLSpanElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const walkers = useRef(new Map<string, Walker>());
  const toy = useRef<Toss | null>(null);
  const grab = useRef<Grab | null>(null);
  const ignoreClick = useRef<string | null>(null);
  const reduced = useRef(!motion);
  const [message, setMessage] = useState("");

  const halfWidth = petWidth * pixelSize / 2;
  const spriteHeight = petHeight * pixelSize;

  function reactTo(walker: Walker, reaction: string, description: string) {
    walker.reaction = reaction;
    walker.happyUntil = performance.now() + 1200;
    setMessage(`${walker.pet.name} ${description}.`);
  }

  function petAnimal(id: string) {
    const walker = walkers.current.get(id);
    if (walker) reactTo(walker, "pet", "enjoyed the pats");
  }

  function throwToy(id: string, kind: Toy) {
    const walker = walkers.current.get(id);
    const yard = yardRef.current;
    if (!walker || !yard?.clientWidth) return;
    if (reduced.current) {
      reactTo(walker, kind, kind === "treat" ? "ate the treat" : "fetched the ball");
      return;
    }
    const width = yard.clientWidth;
    const direction = walker.x > width / 2 ? -1 : 1;
    const target = clamp(walker.x + direction * Math.min(148, width / 3), halfWidth, width - halfWidth);
    const start = clamp(target - direction * 85, halfWidth, width - halfWidth);
    toy.current = { owner: id, kind, start, target, x: start, lift: 0, age: 0, returning: false };
    setMessage(kind === "ball" ? `Ball thrown for ${walker.pet.name}.` : `Treat tossed for ${walker.pet.name}.`);
  }

  function tossAnimal(id: string) {
    const walker = walkers.current.get(id);
    if (!walker) return;
    if (!reduced.current) {
      walker.vx = walker.direction * 165;
      walker.vy = 225;
    }
    reactTo(walker, "toss", "took a little tumble");
  }

  useImperativeHandle(ref, () => ({ pet: petAnimal, toss: throwToy, tossPet: tossAnimal }));

  useEffect(() => {
    const width = yardRef.current?.clientWidth ?? 0;
    const present = new Set(pets.map((pet) => pet.id));
    for (const id of walkers.current.keys()) {
      if (!present.has(id)) walkers.current.delete(id);
    }
    if (toy.current && !present.has(toy.current.owner)) toy.current = null;
    if (grab.current && !present.has(grab.current.id)) grab.current = null;
    pets.forEach((pet, index) => {
      if (walkers.current.has(pet.id)) return;
      const fraction = ((index * 0.618 + 0.19) % 1);
      walkers.current.set(pet.id, {
        pet,
        x: halfWidth + Math.max(0, width - 2 * halfWidth) * fraction,
        lift: 0, vx: 0, vy: 0, direction: index % 2 === 0 ? 1 : -1,
        phase: index * 0.24, reaction: "", happyUntil: 0,
      });
    });
  }, [pets, halfWidth]);

  useEffect(() => {
    const yard = yardRef.current;
    const thrown = toyRef.current;
    if (!yard || !thrown) return;
    const area = yard;
    const prop = thrown;
    let frame = 0;
    let last = 0;
    const snap = (value: number) => Math.round(value / pixelSize) * pixelSize;

    function updateMotion() {
      reduced.current = !motion;
      if (!reduced.current) return;
      toy.current = null;
      for (const walker of walkers.current.values()) {
        walker.vx = 0;
        walker.vy = 0;
        if (grab.current?.id !== walker.pet.id) walker.lift = 0;
      }
    }

    function tick(now: number) {
      const dt = Math.min((now - (last || now)) / 1000, 0.033);
      last = now;
      const width = area.clientWidth;
      const height = area.clientHeight;
      if (width && height) {
        const minX = Math.min(halfWidth, width / 2);
        const maxX = width - minX;
        const ground = height - 5;
        const item = toy.current;
        if (item && !item.returning) {
          item.age += dt;
          const progress = Math.min(1, item.age / 0.58);
          item.x = item.start + (item.target - item.start) * progress;
          item.lift = Math.sin(progress * Math.PI) * Math.min(52, ground / 3);
        }
        for (const walker of walkers.current.values()) {
          const held = grab.current?.id === walker.pet.id && grab.current.moved;
          const airborne = walker.lift > 0 || walker.vy > 0;
          const chase = item?.owner === walker.pet.id && (item.age >= 0.48 || item.returning) ? item : null;
          if (!held && !reduced.current) {
            if (airborne) {
              walker.x += walker.vx * dt;
              walker.lift = Math.max(0, walker.lift + walker.vy * dt);
              walker.vy -= 700 * dt;
              if (walker.lift === 0 && walker.vy < 0) {
                walker.vy = walker.vy < -155 ? -walker.vy * 0.28 : 0;
                walker.vx *= 0.35;
              }
            } else if (chase) {
              const destination = clamp(chase.returning ? chase.start : chase.target, minX, maxX);
              const gap = destination - walker.x;
              if (Math.abs(gap) > 3) {
                walker.direction = Math.sign(gap);
                walker.x += walker.direction * Math.min(Math.abs(gap), 130 * dt);
              } else if (chase.returning || chase.age >= 0.58) {
                if (chase.kind === "ball" && !chase.returning) {
                  chase.returning = true;
                } else {
                  toy.current = null;
                  reactTo(walker, chase.kind, chase.kind === "treat" ? "ate the treat" : "fetched the ball");
                }
              }
            } else if (now > walker.happyUntil) {
              walker.x += walker.direction * 24 * dt;
              if (walker.x <= minX || walker.x >= maxX) walker.direction *= -1;
            }
          }
          walker.x = clamp(walker.x, minX, maxX);
          walker.lift = clamp(walker.lift, 0, Math.max(0, ground - spriteHeight));
          if (chase?.returning) {
            chase.x = walker.x + walker.direction * halfWidth * 0.72;
            chase.lift = walker.lift + spriteHeight * 0.34;
          }

          const button = buttons.current.get(walker.pet.id);
          if (!button) continue;
          const happy = now < walker.happyUntil;
          const walking = !reduced.current && !happy && !held && !airborne;
          if (walking) walker.phase += dt * (chase ? 8 : 4.5);
          const gait = held || airborne ? 3 : walking ? 1 + (Math.floor(walker.phase) % 2) : 0;
          button.style.transform = `translate(${snap(walker.x - halfWidth)}px, ${snap(ground - spriteHeight - walker.lift)}px)`;
          button.style.setProperty("--pet-frame", String(gait));
          button.style.setProperty("--pet-facing", String(walker.direction));
          button.dataset.held = String(Boolean(held));
          button.dataset.reaction = happy ? walker.reaction : "";
        }
        const current = toy.current;
        prop.hidden = !current;
        if (current) {
          prop.dataset.toy = current.kind;
          prop.style.transform = `translate(${snap(current.x - 4)}px, ${snap(ground - 8 - current.lift)}px)`;
        }
      }
      frame = requestAnimationFrame(tick);
    }

    updateMotion();
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [pixelSize, halfWidth, spriteHeight, motion]);

  function grabPet(event: PointerEvent<HTMLButtonElement>, id: string) {
    const walker = walkers.current.get(id);
    if (!walker || !event.isPrimary || event.button !== 0 || grab.current) return;
    ignoreClick.current = null;
    grab.current = {
      id, pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      initialX: walker.x, initialLift: walker.lift, lastX: event.clientX, lastY: event.clientY,
      time: event.timeStamp, vx: 0, vy: 0, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePet(event: PointerEvent<HTMLButtonElement>) {
    const drag = grab.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    const walker = walkers.current.get(drag.id);
    if (!walker) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;

    const dt = Math.max(0.012, (event.timeStamp - drag.time) / 1000);
    drag.vx = clamp((event.clientX - drag.lastX) / dt, -420, 420);
    drag.vy = clamp((drag.lastY - event.clientY) / dt, -320, 340);
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    drag.time = event.timeStamp;
    drag.moved = true;
    walker.x = drag.initialX + dx;
    walker.lift = Math.max(0, drag.initialLift - dy);
  }

  function releasePet(event: PointerEvent<HTMLButtonElement>, toss: boolean) {
    const drag = grab.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    grab.current = null;
    if (!drag.moved) return;
    ignoreClick.current = drag.id;
    const walker = walkers.current.get(drag.id);
    if (!walker) return;
    const canToss = toss && !reduced.current;
    const recent = event.timeStamp - drag.time < 100;
    walker.vx = canToss && recent ? drag.vx : 0;
    walker.vy = canToss ? Math.max(125, recent ? drag.vy : 0) : 0;
    if (!canToss) walker.lift = 0;
    if (toss) reactTo(walker, "toss", "took a little tumble");
  }

  return (
    <section ref={yardRef} className="pet-yard" aria-label="Pets on the desktop">
      <span ref={toyRef} className="pet-yard__toy" aria-hidden="true" hidden />
      {pets.map((pet) => (
        <button
          key={pet.id}
          ref={(element) => {
            if (element) buttons.current.set(pet.id, element);
            else buttons.current.delete(pet.id);
          }}
          className="pet-yard__pet"
          type="button"
          aria-label={`Pet ${pet.name}`}
          title={pet.name}
          onPointerDown={(event) => grabPet(event, pet.id)}
          onPointerMove={movePet}
          onPointerUp={(event) => releasePet(event, true)}
          onPointerCancel={(event) => releasePet(event, false)}
          onLostPointerCapture={(event) => releasePet(event, false)}
          onClick={(event) => {
            if (ignoreClick.current === pet.id && event.detail !== 0) {
              ignoreClick.current = null;
              return;
            }
            petAnimal(pet.id);
          }}
        >
          <PetSprite type={pet.species} />
          <span className="pet-yard__heart" aria-hidden="true">♥</span>
        </button>
      ))}
      <span className="sr-only" role="status">{message}</span>
    </section>
  );
}
