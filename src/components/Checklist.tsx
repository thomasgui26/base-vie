import { Check, Minus, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { addItem, itemKey, parseItem, removeItem, toggleItem, updateItem } from '../lib/race';
import type { Item, ItemGroup, Race, Stop } from '../lib/types';
import { changeRace } from '../store';

export const GROUPS: Record<ItemGroup, string> = {
  donner: 'À donner',
  recuperer: 'À récupérer',
  verifier: 'À vérifier',
};

const IDEAS: Record<ItemGroup, string[]> = {
  donner: ['Flasques pleines', 'Gels', 'Barres', 'Compotes', 'Sandwich', 'Soupe', 'Coca', 'Frontale', 'Piles', 'Chaussettes sèches', 'Veste de pluie', 'Batterie de montre'],
  recuperer: ['Déchets', 'Flasques vides', 'Frontale', 'Bâtons', 'Affaires mouillées'],
  verifier: ['État des pieds', 'Remettre de la crème', 'Recharger la montre', 'A-t-il assez mangé ?', 'Temps de pause'],
};

const byGroup = (items: Item[]) =>
  (Object.keys(GROUPS) as ItemGroup[])
    .map((group) => ({ group, items: items.filter((i) => i.group === group) }))
    .filter((g) => g.items.length);

/** Liste à cocher, le jour de la course. */
export function Checklist({ race, stop }: { race: Race; stop: Stop }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="liste">
      {byGroup(stop.items).map(({ group, items }) => (
        <section key={group}>
          <h3 className="etiquette">{GROUPS[group]}</h3>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <label className="chose">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => changeRace(race.id, (r) => toggleItem(r, stop.id, item.id))}
                  />
                  <span className="case">
                    <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                  </span>
                  <span className="chose-nom">{item.label}</span>
                  {item.qty > 1 && <span className="chose-qte">{item.qty}</span>}
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!stop.items.length && (
        <p className="aide">Rien de noté pour ce point. Ajoute ce que le coureur doit recevoir, rendre ou vérifier.</p>
      )}
      {adding ? (
        <AddItems race={race} stop={stop} autoFocus />
      ) : (
        <button type="button" className="btn btn-petit" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" />
          Ajouter
        </button>
      )}
    </div>
  );
}

/** Liste modifiable, pendant la préparation. */
export function ChecklistEditor({ race, stop }: { race: Race; stop: Stop }) {
  const change = (item: Item, patch: Partial<Item>) => changeRace(race.id, (r) => updateItem(r, stop.id, item.id, patch));
  return (
    <div className="liste">
      {byGroup(stop.items).map(({ group, items }) => (
        <section key={group}>
          <h3 className="etiquette">{GROUPS[group]}</h3>
          <ul>
            {items.map((item) => (
              <li key={item.id} className="chose chose-edition">
                <input
                  className="chose-nom"
                  aria-label="Nom"
                  value={item.label}
                  onChange={(e) => change(item, { label: e.target.value })}
                  onBlur={() => !item.label.trim() && changeRace(race.id, (r) => removeItem(r, stop.id, item.id))}
                />
                <span className="quantite">
                  <button type="button" aria-label={`Moins : ${item.label}`} disabled={item.qty < 2} onClick={() => change(item, { qty: item.qty - 1 })}>
                    <Minus size={15} />
                  </button>
                  <output>{item.qty}</output>
                  <button type="button" aria-label={`Plus : ${item.label}`} onClick={() => change(item, { qty: item.qty + 1 })}>
                    <Plus size={15} />
                  </button>
                </span>
                <button
                  type="button"
                  className="chose-retirer"
                  aria-label={`Retirer ${item.label}`}
                  onClick={() => changeRace(race.id, (r) => removeItem(r, stop.id, item.id))}
                >
                  <Trash2 size={17} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <AddItems race={race} stop={stop} ideas />
    </div>
  );
}

function AddItems({ race, stop, ideas, autoFocus }: { race: Race; stop: Stop; ideas?: boolean; autoFocus?: boolean }) {
  const [group, setGroup] = useState<ItemGroup>('donner');
  const [text, setText] = useState('');

  const add = (entry: string) =>
    changeRace(race.id, (r) =>
      entry
        .split(/[,;\n]/)
        .filter((part) => part.trim())
        .reduce((acc, part) => addItem(acc, stop.id, { ...parseItem(part), group }), r),
    );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add(text);
    setText('');
  };

  const present = new Set(stop.items.filter((i) => i.group === group).map((i) => itemKey(i.label)));
  return (
    <form className="ajout" onSubmit={submit}>
      <fieldset className="choix">
        <legend className="lecteur">Type</legend>
        {(Object.keys(GROUPS) as ItemGroup[]).map((g) => (
          <label key={g}>
            <input type="radio" name={`type-${stop.id}`} checked={group === g} onChange={() => setGroup(g)} />
            <span className="puce">{GROUPS[g]}</span>
          </label>
        ))}
      </fieldset>
      <div className="ajout-ligne">
        <input
          className="saisie"
          aria-label="Choses à ajouter"
          placeholder="2 gels, 1 frontale…"
          value={text}
          autoFocus={autoFocus}
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!text.trim()}>
          Ajouter
        </button>
      </div>
      {ideas && (
        <div className="idees">
          {IDEAS[group]
            .filter((label) => !present.has(itemKey(label)))
            .map((label) => (
              <button key={label} type="button" className="puce" onClick={() => add(label)}>
                <Plus size={14} aria-hidden="true" />
                {label}
              </button>
            ))}
        </div>
      )}
    </form>
  );
}
