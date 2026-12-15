/**
 * Which refresh of a row is the latest.
 *
 * Two refreshes of the same row can overlap, and their answers can come back
 * in either order. Each refresh takes a ticket for its rows; only the rows
 * whose latest ticket it still holds are swapped in, so an older answer
 * never overwrites a newer one. Refreshes of different rows never drop each
 * other's answers.
 *
 * Consumed by the Articles, Categories and Tags stores.
 *
 * @since 1.1.0
 */

/**
 * The latest refresh ticket of each row of one list.
 *
 * @since 1.1.0
 */
export interface RowTickets {
	take: ( ids: number[] ) => number;
	current: < T extends { id: number } >( rows: T[], ticket: number ) => T[];
}

/**
 * Track the latest refresh of each row of one list.
 *
 * @since 1.1.0
 *
 * @return {RowTickets} `take( ids )` starts a refresh of the rows and returns
 *                      its ticket; `current( rows, ticket )` keeps the rows
 *                      of an answer whose latest refresh is still that one.
 */
export function rowTickets(): RowTickets {
	const latest = new Map< number, number >();
	let last = 0;

	return {
		take( ids ) {
			last++;
			ids.forEach( ( id ) => latest.set( id, last ) );

			return last;
		},
		current( rows, ticket ) {
			return rows.filter( ( row ) => latest.get( row.id ) === ticket );
		},
	};
}
