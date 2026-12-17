/**
 * Which refresh of a row is the latest.
 *
 * Two refreshes of the same row can overlap, and their answers can come back
 * in either order. Each refresh takes a ticket for its rows; a row is swapped
 * in only when no newer answer for it was swapped in already, so an older
 * answer never overwrites a newer one, and an older answer still lands when
 * the newer refresh fails. Refreshes of different rows never drop each
 * other's answers.
 *
 * Consumed by the Articles, Categories and Tags stores.
 *
 * @since 1.1.0
 */

/**
 * The refresh tickets of the rows of one list.
 *
 * @since 1.1.0
 */
export interface RowTickets {
	take: () => number;
	current: < T extends { id: number } >( rows: T[], ticket: number ) => T[];
}

/**
 * Track the newest answer applied to each row of one list.
 *
 * @since 1.1.0
 *
 * @return {RowTickets} `take()` starts a refresh and returns its ticket;
 *                      `current( rows, ticket )` keeps the rows of that
 *                      answer that no newer answer has replaced, and records
 *                      them as replaced by it.
 */
export function rowTickets(): RowTickets {
	const applied = new Map< number, number >();
	let last = 0;

	return {
		take() {
			return ++last;
		},
		current( rows, ticket ) {
			return rows.filter( ( row ) => {
				if ( ( applied.get( row.id ) ?? 0 ) > ticket ) {
					return false;
				}

				applied.set( row.id, ticket );

				return true;
			} );
		},
	};
}
