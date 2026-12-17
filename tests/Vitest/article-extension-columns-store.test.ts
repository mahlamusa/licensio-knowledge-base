/**
 * Unit tests of the Articles store's extension column handling.
 *
 * Turning an extension column on saves the preferences at once and reloads
 * the page, so its data arrives; a core column waits for the usual pause and
 * reloads nothing. A sort by a sortable extension column is read from the URL.
 *
 * @since 1.1.0
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { ArticleItem, ArticlePage } from '../../apps/articles/types';

const api = vi.hoisted( () => ( {
	fetchArticles: vi.fn(),
	savePreferences: vi.fn(),
} ) );

vi.mock( '../../apps/articles/api', async ( original ) => ( {
	...( await original< typeof import( '../../apps/articles/api' ) >() ),
	...api,
} ) );

const { useArticlesStore } = await import( '../../apps/articles/store' );

/**
 * A list row.
 *
 * @since 1.1.0
 *
 * @param {number} id    The article ID.
 * @param {string} title The title.
 *
 * @return {ArticleItem} The row.
 */
function row( id: number, title = `Article ${ id }` ): ArticleItem {
	return { id, title, extensions: {} } as ArticleItem;
}

/**
 * A page answer.
 *
 * @since 1.1.0
 *
 * @param {ArticleItem[]} items The rows.
 *
 * @return {ArticlePage} The page.
 */
function page( items: ArticleItem[] ): ArticlePage {
	return {
		items,
		total: items.length,
		pages: 1,
		counts: {} as ArticlePage[ 'counts' ],
	};
}

beforeEach( () => {
	window.licensioKbArticles = {
		root: 'https://example.test/wp-json/licensio-kb/v1/',
		nonce: 'a-nonce',
		extensions: {
			columns: [
				{
					key: 'acme/score',
					label: 'Score',
					group: '',
					defaultVisible: false,
					sortable: true,
					position: '',
				},
			],
			filters: [],
			bulkActions: [],
			rowActions: [],
		},
	};
	setActivePinia( createPinia() );
	vi.useFakeTimers();
	api.fetchArticles.mockResolvedValue( page( [ row( 1 ), row( 2 ) ] ) );
	api.savePreferences.mockImplementation( ( value ) =>
		Promise.resolve( value )
	);
} );

afterEach( () => {
	vi.useRealTimers();
	vi.clearAllMocks();
	delete window.licensioKbArticles;
} );

describe( 'turning an extension column on', () => {
	it( 'saves at once and reloads, so the column gets its data', async () => {
		const store = useArticlesStore();

		store.setPreferences( { columns: [ 'author', 'acme/score' ] } );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 1 );
		expect( api.fetchArticles ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'waits and does not reload for a core column', async () => {
		const store = useArticlesStore();

		store.setPreferences( { columns: [ 'author', 'date' ] } );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( api.savePreferences ).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync( 600 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 1 );
		expect( api.fetchArticles ).not.toHaveBeenCalled();
	} );

	it( 'reads a sort by a sortable extension column from the URL', async () => {
		window.history.replaceState( null, '', '/?orderby=acme/score' );

		const store = useArticlesStore();

		await store.init();

		expect( store.query.orderby ).toBe( 'acme/score' );
		expect( store.sortKeys ).toContain( 'acme/score' );
	} );
} );

describe( 'a default visible extension column', () => {
	/**
	 * Give the page saved preferences in which the server added the column.
	 *
	 * The server adds a default visible column the user was not offered when
	 * they last saved; the app shows what it is given.
	 *
	 * @since 1.1.0
	 *
	 * @return {void}
	 */
	function savedWithTheColumn(): void {
		window.licensioKbArticles = {
			...window.licensioKbArticles,
			preferences: {
				columns: [ 'author', 'acme/score' ],
				per_page: 20,
				columns_chosen: true,
				medium_columns: [],
			},
		};
		window.licensioKbArticles.extensions!.columns[ 0 ].defaultVisible = true;
	}

	it( 'shows when the saved preferences hold it', () => {
		savedWithTheColumn();

		expect( useArticlesStore().visibleColumns ).toEqual( [
			'author',
			'acme/score',
		] );
	} );

	it( 'saves without it when hidden, and the app never adds it back', async () => {
		savedWithTheColumn();

		const store = useArticlesStore();

		store.pickColumns( [ 'author' ] );
		await vi.advanceTimersByTimeAsync( 600 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 1 );
		expect( api.savePreferences.mock.calls[ 0 ][ 0 ].columns ).toEqual( [
			'author',
		] );
		expect( api.fetchArticles ).not.toHaveBeenCalled();
		expect( store.visibleColumns ).toEqual( [ 'author' ] );
	} );
} );

describe( 'saving preferences', () => {
	it( 'sends a save only after the one in flight settles', async () => {
		const store = useArticlesStore();
		let settle: ( value: unknown ) => void = () => undefined;

		api.savePreferences.mockReturnValueOnce(
			new Promise( ( resolve ) => ( settle = resolve ) )
		);

		store.setPreferences( { columns: [ 'author', 'date' ] } );
		await vi.advanceTimersByTimeAsync( 600 );
		store.setPreferences( { columns: [ 'author', 'acme/score' ] } );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 1 );

		settle( {} );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 2 );
		expect( api.savePreferences.mock.calls[ 1 ][ 0 ].columns ).toEqual( [
			'author',
			'acme/score',
		] );
		expect( api.fetchArticles ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'sends the next save when the one in flight never answers', async () => {
		const store = useArticlesStore();

		api.savePreferences.mockReturnValueOnce(
			new Promise( () => undefined )
		);

		store.setPreferences( { columns: [ 'author', 'date' ] } );
		await vi.advanceTimersByTimeAsync( 600 );
		store.setPreferences( { columns: [ 'author' ] } );
		await vi.advanceTimersByTimeAsync( 600 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 1 );

		await vi.advanceTimersByTimeAsync( 10000 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'still sends the next save after one fails', async () => {
		const store = useArticlesStore();

		api.savePreferences.mockRejectedValueOnce( new Error( 'Offline' ) );

		store.setPreferences( { columns: [ 'author', 'date' ] } );
		await vi.advanceTimersByTimeAsync( 600 );
		store.setPreferences( { columns: [ 'author' ] } );
		await vi.advanceTimersByTimeAsync( 600 );

		expect( api.savePreferences ).toHaveBeenCalledTimes( 2 );
	} );
} );
