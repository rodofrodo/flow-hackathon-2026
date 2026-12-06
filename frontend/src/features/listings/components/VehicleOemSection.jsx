export default function VehicleOemSection({ form, vehicleMakes, idPrefix, onFieldChange }) {
  return (
    <div className="form-section-box stack-md">
      <div className="field-label">Dane pojazdu i numer katalogowy OEM</div>

      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-oem`}>
            Główny numer OEM
          </label>
          <input
            id={`${idPrefix}-oem`}
            type="text"
            className="auth-input"
            maxLength={64}
            placeholder="np. 03L253016T"
            value={form.oemNumber}
            onChange={(e) => onFieldChange("oemNumber", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-make`}>
            Marka pojazdu
          </label>
          <select
            id={`${idPrefix}-make`}
            className="auth-input"
            value={form.vehicleMakeId}
            onChange={(e) => onFieldChange("vehicleMakeId", e.target.value)}
          >
            <option value="">Wybierz markę (opcjonalnie)</option>
            {vehicleMakes.map((make) => (
              <option key={make.id} value={make.id}>
                {make.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-model`}>
            Model
          </label>
          <input
            id={`${idPrefix}-model`}
            type="text"
            className="auth-input"
            maxLength={80}
            placeholder="np. Passat B7 / Octavia II"
            value={form.modelName}
            onChange={(e) => onFieldChange("modelName", e.target.value)}
          />
        </div>
      </div>

      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-engine`}>
            Silnik / kod silnika
          </label>
          <input
            id={`${idPrefix}-engine`}
            type="text"
            className="auth-input"
            maxLength={80}
            placeholder="np. 2.0 TDI CFFB"
            value={form.engineSpec}
            onChange={(e) => onFieldChange("engineSpec", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-year-from`}>
            Rocznik od
          </label>
          <input
            id={`${idPrefix}-year-from`}
            type="number"
            min={1950}
            max={2100}
            className="auth-input"
            placeholder="np. 2010"
            value={form.yearFrom}
            onChange={(e) => onFieldChange("yearFrom", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-year-to`}>
            Rocznik do
          </label>
          <input
            id={`${idPrefix}-year-to`}
            type="number"
            min={1950}
            max={2100}
            className="auth-input"
            placeholder="np. 2015"
            value={form.yearTo}
            onChange={(e) => onFieldChange("yearTo", e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
