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

type YardItem = {
  id: number;
  owner: string;
  kind: Toy;
  start: number;
  target: number;
  x: number;
  lift: number;
  age: number;
  state: "airborne" | "floor" | "held" | "returning";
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

const pileSpacing = 26;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function PetYard({ pets, pixelSize, motion, ref }: {
  pets: Pet[];
  pixelSize: number;
  motion: boolean;
  ref: Ref<PetYardHandle>;
}) {
  const yardRef = useRef<HTMLElement>(null);
  const itemButtons = useRef(new Map<number, HTMLButtonElement>());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const walkers = useRef(new Map<string, Walker>());
  const items = useRef(new Map<number, YardItem>());
  const fetching = useRef(new Map<string, number>());
  const nextId = useRef(0);
  const [yardItems, setYardItems] = useState<YardItem[]>([]);
  const itemDrag = useRef<{ id: number; pointer: number; x: number; y: number; lift: number; moved: boolean } | null>(null);
  const suppressItemClick = useRef<number | null>(null);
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
    const width = yard.clientWidth;
    const direction = walker.x > width / 2 ? -1 : 1;
    const target = clamp(walker.x + direction * Math.min(148, width / 3), halfWidth, width - halfWidth);
    const start = clamp(target - direction * 85, halfWidth, width - halfWidth);
    const idForItem = ++nextId.current;
    const item: YardItem = {
      id: idForItem, owner: id, kind, start, target, x: reduced.current ? target : start,
      lift: 0, age: 0, state: reduced.current ? "floor" : "airborne",
    };
    items.current.set(item.id, item);
    setYardItems((current) => [...current, item]);
    if (!fetching.current.has(id)) fetching.current.set(id, item.id);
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
    for (const id of fetching.current.keys()) {
      if (!present.has(id)) {
        const item = items.current.get(fetching.current.get(id)!);
        if (item?.state === "returning") item.state = "floor";
        fetching.current.delete(id);
      }
    }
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
    if (!yard) return;
    const area = yard;
    let frame = 0;
    let last = 0;
    const snap = (value: number) => Math.round(value / pixelSize) * pixelSize;

    function updateMotion() {
      reduced.current = !motion;
      if (!reduced.current) return;
      for (const item of items.current.values()) {
        if (item.state === "airborne") {
          item.x = item.target;
          item.state = "floor";
        }
        if (item.state !== "held") item.lift = 0;
      }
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
        for (const item of items.current.values()) {
          if (item.state === "held") continue;
          item.age += dt;
          if (item.state !== "airborne") continue;
          const progress = Math.min(1, item.age / 0.58);
          item.x = item.start + (item.target - item.start) * progress;
          item.lift = Math.sin(progress * Math.PI) * Math.min(52, ground / 3);
          if (progress === 1) item.state = "floor";
        }
        for (const walker of walkers.current.values()) {
          const held = grab.current?.id === walker.pet.id && grab.current.moved;
          const airborne = walker.lift > 0 || walker.vy > 0;
          const target = items.current.get(fetching.current.get(walker.pet.id) ?? 0);
          const chase = target && (target.state === "floor" || target.state === "returning") ? target : null;
          function finish(item: YardItem) {
            fetching.current.delete(walker.pet.id);
            if (item.kind === "treat") {
              items.current.delete(item.id);
              setYardItems((current) => current.filter((candidate) => candidate.id !== item.id));
            } else {
              item.state = "floor";
              item.lift = 0;
              if (!reduced.current) item.x = walker.x;
            }
            reactTo(walker, item.kind, item.kind === "treat" ? "ate the treat" : "fetched the ball");
          }
          if (!held && reduced.current && chase && chase.age >= 0.45) finish(chase);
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
              const destination = clamp(chase.state === "returning" ? chase.start : chase.x, minX, maxX);
              const gap = destination - walker.x;
              if (Math.abs(gap) > 3) {
                walker.direction = Math.sign(gap);
                walker.x += walker.direction * Math.min(Math.abs(gap), 130 * dt);
              } else if (chase.kind === "ball" && chase.state !== "returning") {
                chase.state = "returning";
              } else {
                finish(chase);
              }
            } else if (now > walker.happyUntil) {
              walker.x += walker.direction * 24 * dt;
              if (walker.x <= minX || walker.x >= maxX) walker.direction *= -1;
            }
          }
          walker.x = clamp(walker.x, minX, maxX);
          walker.lift = clamp(walker.lift, 0, Math.max(0, ground - spriteHeight));
          if (chase?.state === "returning") {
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
        const piles = new Map<number, YardItem[]>();
        const covered = new Set<number>();
        for (const item of items.current.values()) {
          item.x = clamp(item.x, 12, Math.max(12, width - 12));
          if (item.state !== "floor") continue;
          const column = clamp(Math.round((item.x - 12) / pileSpacing), 0, Math.max(0, Math.floor((width - 24) / pileSpacing)));
          item.x = 12 + column * pileSpacing;
          const pile = piles.get(column) ?? [];
          pile.push(item);
          piles.set(column, pile);
        }
        for (const pile of piles.values()) {
          const step = Math.min(10, Math.max(0, ground - 24) / Math.max(1, pile.length - 1));
          pile.forEach((item, index) => {
            item.lift = index * step;
            if (index < pile.length - 1) covered.add(item.id);
          });
        }
        for (const item of items.current.values()) {
          const element = itemButtons.current.get(item.id);
          if (!element) continue;
          const isCovered = covered.has(item.id);
          if (element.inert !== isCovered) {
            element.inert = isCovered;
            if (isCovered) element.setAttribute("aria-hidden", "true");
            else element.removeAttribute("aria-hidden");
          }
          const lift = Math.min(item.lift, ground - 14);
          element.style.transform = `translate(${snap(item.x)}px, ${snap(ground - lift)}px)`;
          element.dataset.state = item.state;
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

  function offerItem(item: YardItem) {
    const walker = walkers.current.get(item.owner) ?? walkers.current.values().next().value;
    if (!walker) return;
    for (const [id, target] of fetching.current) {
      const previous = items.current.get(target);
      if (id === walker.pet.id || target === item.id) {
        if (previous?.state === "returning") previous.state = "floor";
        fetching.current.delete(id);
      }
    }
    item.owner = walker.pet.id;
    fetching.current.set(item.owner, item.id);
    setMessage(`${item.kind === "ball" ? "Ball offered" : "Treat offered"} to ${walker.pet.name}.`);
  }

  function startItem(event: PointerEvent<HTMLButtonElement>, item: YardItem) {
    if (!event.isPrimary || event.button !== 0 || itemDrag.current) return;
    suppressItemClick.current = null;
    itemDrag.current = {
      id: item.id, pointer: event.pointerId, x: event.clientX - item.x,
      y: event.clientY, lift: item.lift, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveItem(event: PointerEvent<HTMLButtonElement>, item: YardItem) {
    const drag = itemDrag.current;
    if (!drag || drag.id !== item.id || drag.pointer !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = drag.y - event.clientY;
    if (!drag.moved && Math.hypot(x - item.x, y) < 4) return;
    drag.moved = true;
    item.state = "held";
    item.x = x;
    item.lift = Math.max(0, drag.lift + y);
  }

  function restItem(item: YardItem) {
    item.state = "floor";
    item.lift = 0;
    // A moved item lands on top of the pile, including after a keyboard move.
    items.current.delete(item.id);
    items.current.set(item.id, item);
  }

  function dropItem(event: PointerEvent<HTMLButtonElement>, item: YardItem) {
    const drag = itemDrag.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    itemDrag.current = null;
    if (!drag.moved || drag.id !== item.id) return;
    suppressItemClick.current = item.id;
    restItem(item);
    setMessage(`${item.kind === "ball" ? "Ball" : "Treat"} moved.`);
  }

  return (
    <section ref={yardRef} className="pet-yard" aria-label="Pets on the desktop">
      {yardItems.map((item) => (
        <button key={item.id} className="pet-yard__toy" type="button" data-toy={item.kind}
          aria-label={`${item.kind === "ball" ? "Ball" : "Treat"} ${item.id}`}
          title="Drag to move, or click to offer to a pet"
          ref={(element) => {
            if (element) itemButtons.current.set(item.id, element);
            else itemButtons.current.delete(item.id);
          }}
          onPointerDown={(event) => startItem(event, item)}
          onPointerMove={(event) => moveItem(event, item)}
          onPointerUp={(event) => dropItem(event, item)}
          onPointerCancel={(event) => dropItem(event, item)}
          onLostPointerCapture={(event) => dropItem(event, item)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            item.x += event.key === "ArrowLeft" ? -pileSpacing : pileSpacing;
            restItem(item);
          }}
          onClick={(event) => {
            if (event.detail && suppressItemClick.current === item.id) {
              suppressItemClick.current = null;
              return;
            }
            offerItem(item);
          }}
        />
      ))}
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
