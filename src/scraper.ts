interface Env {
	DB: D1Database;
}

interface BrregAdresse {
	postnummer?: string;
	kommunenummer?: string;
}

interface BrregNaeringskode {
	kode?: string;
}

interface BrregOrganisasjonsform {
	kode?: string;
}

interface BrregEnhet {
	organisasjonsnummer?: string;
	navn?: string;
	organisasjonsform?: BrregOrganisasjonsform;
	naeringskode1?: BrregNaeringskode;
	forretningsadresse?: BrregAdresse;
	postadresse?: BrregAdresse;
	stiftelsesdato?: string;
	antallAnsatte?: number;
	konkurs?: boolean;
	slettedato?: string;
	registreringsdatoEnhetsregisteret?: string;
	sistOppdatertEnhetsregisteret?: string;
}

interface BrregPage {
	_embedded?: {
		enheter?: BrregEnhet[];
	};
	page?: {
		size?: number;
		totalElements?: number;
		totalPages?: number;
		number?: number;
	};
}

interface CompanyRow {
	organisasjonsnummer: string;
	navn: string | null;
	organisasjonsform: string | null;
	naeringskode: string | null;
	postnummer: string | null;
	kommunenummer: string | null;
	stiftelsesdato: string | null;
	antall_ansatte: number | null;
	konkurs: number;
	slettet: number;
	sist_oppdatert: string | null;
}

interface ScraperSummary {
	fetched: number;
	upserted: number;
	changed: number;
	pages: number;
	errors: number;
}

const BASE_URL = "https://data.brreg.no/enhetsregisteret/api/enheter";
const PAGE_SIZE = 200;
const MAX_PAGES = 50;
const REQUEST_DELAY_MS = 1100;

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function toBoolInt(value: unknown): number {
	if (value === true) return 1;
	if (typeof value === "string" && value.length > 0) return 1;
	return 0;
}

function mapEntity(e: BrregEnhet): CompanyRow | null {
	const orgnr = e.organisasjonsnummer;
	if (!orgnr) return null;
	const adr = e.forretningsadresse ?? e.postadresse ?? {};
	return {
		organisasjonsnummer: orgnr,
		navn: e.navn ?? null,
		organisasjonsform: e.organisasjonsform?.kode ?? null,
		naeringskode: e.naeringskode1?.kode ?? null,
		postnummer: adr.postnummer ?? null,
		kommunenummer: adr.kommunenummer ?? null,
		stiftelsesdato: e.stiftelsesdato ?? null,
		antall_ansatte: typeof e.antallAnsatte === "number" ? e.antallAnsatte : null,
		konkurs: toBoolInt(e.konkurs),
		slettet: toBoolInt(e.slettedato),
		sist_oppdatert:
			e.sistOppdatertEnhetsregisteret ??
			e.registreringsdatoEnhetsregisteret ??
			null,
	};
}

async function fetchPage(page: number): Promise<BrregPage | null> {
	const url = new URL(BASE_URL);
	url.searchParams.set("size", String(PAGE_SIZE));
	url.searchParams.set("page", String(page));
	url.searchParams.set("sort", "sistOppdatertEnhetsregisteret,desc");

	try {
		const res = await fetch(url.toString(), {
			headers: { Accept: "application/json" },
		});
		if (!res.ok) {
			console.error(`brreg fetch failed page=${page} status=${res.status}`);
			return null;
		}
		return (await res.json()) as BrregPage;
	} catch (err) {
		console.error(
			`brreg fetch error page=${page}: ${err instanceof Error ? err.message : String(err)}`,
		);
		return null;
	}
}

async function upsertRow(
	db: D1Database,
	row: CompanyRow,
): Promise<{ upserted: boolean; changed: boolean }> {
	try {
		const existing = await db
			.prepare(
				"SELECT sist_oppdatert FROM companies WHERE organisasjonsnummer = ?1",
			)
			.bind(row.organisasjonsnummer)
			.first<{ sist_oppdatert: string | null }>();

		const changed =
			existing === null || existing.sist_oppdatert !== row.sist_oppdatert;

		await db
			.prepare(
				`INSERT INTO companies (
					organisasjonsnummer, navn, organisasjonsform, naeringskode,
					postnummer, kommunenummer, stiftelsesdato, antall_ansatte,
					konkurs, slettet, sist_oppdatert
				) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
				ON CONFLICT(organisasjonsnummer) DO UPDATE SET
					navn = excluded.navn,
					organisasjonsform = excluded.organisasjonsform,
					naeringskode = excluded.naeringskode,
					postnummer = excluded.postnummer,
					kommunenummer = excluded.kommunenummer,
					stiftelsesdato = excluded.stiftelsesdato,
					antall_ansatte = excluded.antall_ansatte,
					konkurs = excluded.konkurs,
					slettet = excluded.slettet,
					sist_oppdatert = excluded.sist_oppdatert`,
			)
			.bind(
				row.organisasjonsnummer,
				row.navn,
				row.organisasjonsform,
				row.naeringskode,
				row.postnummer,
				row.kommunenummer,
				row.stiftelsesdato,
				row.antall_ansatte,
				row.konkurs,
				row.slettet,
				row.sist_oppdatert,
			)
			.run();

		return { upserted: true, changed };
	} catch (err) {
		console.error(
			`upsert failed orgnr=${row.organisasjonsnummer}: ${err instanceof Error ? err.message : String(err)}`,
		);
		return { upserted: false, changed: false };
	}
}

export async function runScraper(env: Env): Promise<ScraperSummary> {
	const summary: ScraperSummary = {
		fetched: 0,
		upserted: 0,
		changed: 0,
		pages: 0,
		errors: 0,
	};

	try {
		for (let page = 0; page < MAX_PAGES; page++) {
			const data = await fetchPage(page);
			if (data === null) {
				summary.errors++;
				break;
			}

			const enheter = data._embedded?.enheter ?? [];
			if (enheter.length === 0) break;

			summary.pages++;

			const rows: CompanyRow[] = [];
			for (const e of enheter) {
				const row = mapEntity(e);
				if (row !== null) rows.push(row);
			}
			summary.fetched += rows.length;

			for (const row of rows) {
				const result = await upsertRow(env.DB, row);
				if (result.upserted) summary.upserted++;
				else summary.errors++;
				if (result.changed) summary.changed++;
			}

			const totalPages = data.page?.totalPages ?? 0;
			if (totalPages > 0 && page + 1 >= totalPages) break;

			await sleep(REQUEST_DELAY_MS);
		}
	} catch (err) {
		console.error(
			`runScraper unexpected error: ${err instanceof Error ? err.message : String(err)}`,
		);
		summary.errors++;
	}

	console.log(
		`brreg scraper done: pages=${summary.pages} fetched=${summary.fetched} upserted=${summary.upserted} changed=${summary.changed} errors=${summary.errors}`,
	);

	return summary;
}