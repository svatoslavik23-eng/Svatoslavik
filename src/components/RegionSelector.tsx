"use client";

import { useEffect, useState } from "react";
import type { RegionsResponse, Region, Operator } from "./regions";

type Props = {
  onChange: (region: Region, operator: Operator, group: string) => void;
};

export default function RegionSelector({ onChange }: Props) {
  const [regions, setRegions] = useState<RegionsResponse | null>(null);
  const [regionId, setRegionId] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [group, setGroup] = useState("1.1");

  useEffect(() => {
    fetch("/api/regions")
      .then((response) => {
        if (!response.ok) throw new Error("Не вдалося завантажити області");
        return response.json();
      })
      .then((data: RegionsResponse) => {
        setRegions(data);

        const savedRegion = localStorage.getItem("power-region") || "";
        const savedOperator = localStorage.getItem("power-operator") || "";
        const savedGroup = localStorage.getItem("power-group") || "1.1";

        const initialRegion = data.regions.find((item) => item.id === savedRegion) ?? data.regions[0];
        const initialOperator = initialRegion?.operators.find((item) => item.id === savedOperator)
          ?? initialRegion?.operators[0];

        if (initialRegion) {
          setRegionId(initialRegion.id);
          setOperatorId(initialOperator?.id || "");
          setGroup(savedGroup);
        }
      })
      .catch(() => setRegions(null));
  }, []);

  useEffect(() => {
    if (!regions || !regionId || !operatorId) return;

    const region = regions.regions.find((item) => item.id === regionId);
    const operator = region?.operators.find((item) => item.id === operatorId);

    if (region && operator) {
      localStorage.setItem("power-region", regionId);
      localStorage.setItem("power-operator", operatorId);
      localStorage.setItem("power-group", group);
      onChange(region, operator, group);
    }
  }, [regions, regionId, operatorId, group, onChange]);

  if (!regions) return <p className="muted">Завантаження областей…</p>;

  const selectedRegion = regions.regions.find((region) => region.id === regionId);

  return (
    <section className="region-selector card">
      <label>
        Область
        <select
          value={regionId}
          onChange={(event) => {
            setRegionId(event.target.value);
            setOperatorId("");
          }}
        >
          <option value="">Оберіть область</option>
          {regions.regions.map((region) => (
            <option key={region.id} value={region.id}>{region.name}</option>
          ))}
        </select>
      </label>

      {selectedRegion && (
        <label>
          Оператор / обленерго
          <select
            value={operatorId}
            onChange={(event) => setOperatorId(event.target.value)}
          >
            <option value="">Оберіть оператора</option>
            {selectedRegion.operators.map((operator) => (
              <option key={operator.id} value={operator.id}>{operator.name}</option>
            ))}
          </select>
        </label>
      )}

      {selectedRegion && (
        <label>
          Черга / підчерга
          <input
            value={group}
            onChange={(event) => setGroup(event.target.value)}
            placeholder="Наприклад, 1.1"
          />
        </label>
      )}

      <details>
        <summary>Загальне джерело</summary>
        <p><strong>{regions.national.name}</strong></p>
        <a href={regions.national.website} target="_blank" rel="noreferrer">Офіційний сайт</a>
        {regions.national.telegram && (
          <> · <a href={regions.national.telegram} target="_blank" rel="noreferrer">Telegram</a></>
        )}
      </details>
    </section>
  );
}
