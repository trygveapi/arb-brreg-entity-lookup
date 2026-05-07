CREATE TABLE IF NOT EXISTS companies (
    organisasjonsnummer TEXT,
    navn TEXT,
    organisasjonsform TEXT,
    naeringskode TEXT,
    postnummer TEXT,
    kommunenummer TEXT,
    stiftelsesdato TEXT,
    antall_ansatte INTEGER,
    konkurs BOOLEAN,
    slettet BOOLEAN,
    sist_oppdatert TEXT,
    PRIMARY KEY (organisasjonsnummer)
);
CREATE INDEX IF NOT EXISTS idx_companies_navn ON companies(navn);
CREATE INDEX IF NOT EXISTS idx_companies_organisasjonsform ON companies(organisasjonsform);
CREATE INDEX IF NOT EXISTS idx_companies_naeringskode ON companies(naeringskode);
CREATE INDEX IF NOT EXISTS idx_companies_postnummer ON companies(postnummer);
CREATE INDEX IF NOT EXISTS idx_companies_kommunenummer ON companies(kommunenummer);
CREATE INDEX IF NOT EXISTS idx_companies_konkurs ON companies(konkurs);
CREATE INDEX IF NOT EXISTS idx_companies_slettet ON companies(slettet);
CREATE INDEX IF NOT EXISTS idx_companies_sist_oppdatert ON companies(sist_oppdatert);
