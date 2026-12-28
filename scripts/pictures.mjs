// Takes the pictures of the documentation, on four throwaway sites, with the theme in sources/.
// Needs a browser once: npx playwright-core install chromium. A name or two limits it, such as "header- offer-1".
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from 'documentation-site/config';
import { folderOf } from 'documentation-site/files';
import { api, close, editor, finish, open, origin, sharp, show, visit } from 'documentation-site/playground';

const theme = folderOf( 'base-layr' );
const only = process.argv.slice( 2 );
const out = join( root, 'images' );
const failed = [];
const work = mkdtempSync( join( tmpdir(), 'base-layr-' ) );
process.on( 'exit', () => rmSync( work, { recursive: true, force: true } ) );
mkdirSync( out, { recursive: true } );

// The zip a person uploads. It is one version ahead of the theme on the site, for the update.
const release = join( work, 'zip/base-layr' );
const left = readFileSync( join( theme, '.distignore' ), 'utf8' ).split( '\n' ).filter( ( line ) => line.startsWith( '/' ) ).map( ( line ) => theme + line );
cpSync( theme, release, { recursive: true, filter: ( path ) => ! left.includes( path ) && ! path.endsWith( '/.distignore' ) } );
writeFileSync( join( release, 'style.css' ), readFileSync( join( release, 'style.css' ), 'utf8' ).replace( /^(Version: \d+\.\d+\.)(\d+)/m, ( match, start, patch ) => start + ( Number( patch ) + 1 ) ) );
const zip = join( work, 'zip/base-layr.zip' );
execFileSync( 'zip', [ '-rqX', zip, 'base-layr' ], { cwd: join( work, 'zip' ) } );

// The logo that a person uploads: the mark of this website. Only the pictures of pages about the logo show it.
const assets = join( work, 'assets' );
mkdirSync( assets );
await sharp( join( root, 'mark.svg' ), { density: 72 * 16 } ).png().toFile( join( assets, 'base-layr-logo.png' ) );

const activate = { step: 'activateTheme', themeFolderName: 'base-layr' };
const php = ( code ) => ( { step: 'runPHP', code: '<?php require "/wordpress/wp-load.php"; ' + code } );
const plugin = ( slug ) => ( { step: 'installPlugin', pluginData: { resource: 'wordpress.org/plugins', slug }, options: { activate: true } } );
const seed = ( file ) => ( { step: 'wp-cli', command: `wp eval-file /wordpress/wp-content/themes/base-layr/demo/${ file }.php` } );
const mounts = [
	[ theme, 'themes/base-layr' ],
	[ join( root, 'scripts/site.php' ), 'mu-plugins/site.php' ],
	[ assets, 'assets' ],
];
const SITES = {
	new: [ activate, php( 'base_layr_site_setup( "Base Layr", array() ); update_option( "blogdescription", "" );' ) ],
	pages: [ activate, php( 'base_layr_site_pages( array( "Work", "Services", "About", "Contact" ) ); base_layr_site_setup( "Base Layr", array() ); update_option( "blogdescription", "" );' ) ],
	studio: [ activate, plugin( 'simple-local-avatars' ), seed( 'seed' ), php( 'base_layr_site_setup( "Base Layr", array( "Work", "Services", "About", "Contact" ) );' ) ],
	shop: [ activate, plugin( 'simple-local-avatars' ), plugin( 'woocommerce' ), seed( 'seed' ), seed( 'seed-shop' ), php( 'base_layr_site_attributes(); base_layr_site_setup( "Base Layr", array( "Work", "Services", "Shop", "About", "Contact" ) );' ) ],
};

// Narrower than the 1440 of a large screen, so that text stays readable in a column of 700 pixels.
const DESKTOP = 1280;

async function picture( name, task ) {
	if ( ! wanted( name ) ) {
		return;
	}
	try {
		const taken = sharp( await task() );
		await ( name.endsWith( '.jpg' ) ? taken.jpeg( { quality: 86 } ).toFile( join( out, name ) ) : taken.png( { compressionLevel: 9 } ).toFile( join( out, name + '.png' ) ) );
		console.log( name );
	} catch ( error ) {
		failed.push( name );
		console.error( name + ': ' + String( error ).split( '\n' ).slice( 0, 4 ).join( ' ' ) );
	}
}

const wanted = ( name ) => ! only.length || only.some( ( word ) => name.startsWith( word ) );

/** Signed in, at the size every desktop picture has. */
const admin = ( task, height = 900, width = DESKTOP ) => visit( width, height, 2, task );

/** Signed out. The throwaway site signs a new browser in unless it has this cookie. */
const guest = ( task, width = DESKTOP, height = 900 ) => visit( width, height, 2, async ( page, context ) => {
	await context.clearCookies();
	await context.addCookies( [ { name: 'playground_auto_login_already_happened', value: '1', url: origin } ] );
	return task( page );
} );

/** Changes the site through the REST API, from a page that can talk to it. */
const change = ( task ) => admin( async ( page ) => {
	await editor( page, '/wp-admin/post-new.php' );
	return task( page, ( ...request ) => api( page, ...request ) );
} );

const clip = ( page, x, y, width, height ) => page.screenshot( { fullPage: true, clip: { x, y, width, height } } );

const pause = ( page, time = 800 ) => page.waitForTimeout( time );

const sidebar = async ( page, tab ) => {
	const button = page.getByRole( 'button', { name: 'Settings', exact: true } );
	if ( await button.getAttribute( 'aria-pressed' ) === 'false' ) {
		await button.click();
	}
	const area = page.locator( '.interface-complementary-area' );
	if ( tab ) {
		await area.getByRole( 'tab', { name: tab, exact: true } ).click();
	}
	await pause( page );
	return area;
};

const noSidebar = async ( page ) => {
	await page.evaluate( () => window.wp.data.dispatch( 'core/interface' ).disableComplementaryArea( 'core' ) );
	await pause( page );
};

const canvas = ( page ) => page.frameLocator( 'iframe[name="editor-canvas"]' );

/** Selects the first block of a type, or the first whose attributes hold the key. */
const select = ( page, name, key = '' ) => page.evaluate( ( [ type, value ] ) => {
	const store = window.wp.data.select( 'core/block-editor' );
	const id = store.getClientIdsWithDescendants().find( ( item ) => store.getBlockName( item ) === type && JSON.stringify( store.getBlockAttributes( item ) ).includes( value ) );
	window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id );
}, [ name, key ] );

const patternsTab = async ( page, category ) => {
	await page.getByRole( 'button', { name: 'Block Inserter', exact: true } ).click();
	await page.getByRole( 'tab', { name: 'Patterns' } ).click();
	await page.getByRole( 'tab', { name: category, exact: true } ).or( page.getByRole( 'button', { name: category, exact: true } ) ).first().click();
	await pause( page, 5000 );
};

const markup = ( ...slugs ) => slugs.map( ( slug ) => `<!-- wp:pattern {"slug":"base-layr/${ slug }"} /-->` ).join( '' );

/** Publishes a page that holds the patterns and nothing else, and returns its address. */
const publish = ( title, content, template = 'page-no-title' ) => change( async ( page, rest ) => {
	for ( const old of await rest( `/wp/v2/pages?slug=${ title }&status=publish` ) ) {
		await rest( `/wp/v2/pages/${ old.id }?force=true`, 'DELETE' );
	}
	const { id, link } = await rest( '/wp/v2/pages', 'POST', { title, slug: title, status: 'publish', template, content } );
	return { id, path: new URL( link ).pathname };
} );

/** A style or a palette by its name. Without one, the theme's own. */
const wear = ( ...names ) => change( async ( page, rest ) => {
	const id = await page.evaluate( () => window.wp.data.resolveSelect( 'core' ).__experimentalGetCurrentGlobalStylesId() );
	const variations = await rest( '/wp/v2/global-styles/themes/base-layr/variations' );
	const worn = names.map( ( name ) => variations.find( ( item ) => item.title === name ) );
	await rest( '/wp/v2/global-styles/' + id, 'POST', { settings: Object.assign( {}, ...worn.map( ( item ) => item.settings ) ), styles: Object.assign( {}, ...worn.map( ( item ) => item.styles ) ) } );
} );

const logo = ( shown ) => change( async ( page, rest ) => {
	let [ image ] = await rest( '/wp/v2/media?search=base-layr-logo' );
	image ??= await page.evaluate( async () => {
		const body = new FormData();
		body.append( 'file', await ( await fetch( '/wp-content/assets/base-layr-logo.png' ) ).blob(), 'base-layr-logo.png' );
		body.append( 'title', 'base-layr-logo' );
		body.append( 'alt_text', 'Base Layr' );
		return window.wp.apiFetch( { path: '/wp/v2/media', method: 'POST', body } );
	} );
	await rest( '/wp/v2/settings', 'POST', { site_logo: shown ? image.id : 0 } );
} );

/** What the pattern pages show, without the header and the footer. */
const pattern = async ( slugs, { until, width = DESKTOP, gap = 0, style = '' } = {} ) => {
	const { path } = await publish( 'show-' + [ slugs ].flat().join( '-' ), `<!-- wp:group {"anchor":"shot","align":"full","layout":{"type":"constrained"}} --><div class="wp-block-group alignfull" id="shot">${ markup( ...[ slugs ].flat() ) }</div><!-- /wp:group -->` );
	return guest( async ( page ) => {
		await show( page, path );
		await page.addStyleTag( { content: 'header,footer{display:none!important}' + style } );
		await pause( page );
		const box = await page.locator( '#shot' ).boundingBox();
		const end = until ? await page.locator( until ).first().boundingBox() : null;
		return clip( page, 0, Math.floor( box.y ), width, Math.ceil( end ? end.y - box.y - gap : box.height ) );
	}, width );
};

async function fresh() {
	await picture( 'install-2', () => guest( async ( page ) => {
		await show( page, '/' );
		const footer = await page.locator( 'footer' ).last().boundingBox();
		return clip( page, 0, 0, DESKTOP, Math.ceil( footer.y + footer.height ) );
	} ) );
	const upload = async ( page ) => {
		await page.goto( origin + '/wp-admin/theme-install.php' );
		await page.addStyleTag( { content: '#wpadminbar{display:none!important}html.wp-toolbar{padding-top:0!important}' } );
		await page.getByRole( 'button', { name: 'Upload Theme' } ).click();
		await page.locator( '#themezip' ).setInputFiles( zip );
		await pause( page );
	};
	await picture( 'install-1', () => admin( async ( page ) => {
		await upload( page );
		const box = await page.locator( '.wp-upload-form' ).boundingBox();
		return clip( page, 160, 0, DESKTOP - 160, Math.ceil( box.y + box.height ) + 24 );
	} ) );
	await picture( 'update-1', () => admin( async ( page ) => {
		await upload( page );
		await page.getByRole( 'button', { name: 'Install Now' } ).click();
		await page.getByRole( 'link', { name: 'Replace installed with uploaded' } ).waitFor( { timeout: 60000 } );
		await page.addStyleTag( { content: '#wpadminbar{display:none!important}html.wp-toolbar{padding-top:0!important}' } );
		// The site of the theme does not say who makes it, so the picture leaves that row out.
		await page.locator( '.update-from-upload-comparison tr' ).filter( { has: page.getByText( 'Author', { exact: true } ) } ).evaluate( ( row ) => row.remove() );
		const from = await page.locator( '.update-from-upload-heading' ).boundingBox();
		const to = await page.getByRole( 'link', { name: 'Replace installed with uploaded' } ).boundingBox();
		return clip( page, 160, Math.floor( from.y ) - 12, 800, Math.ceil( to.y + to.height - from.y ) + 36 );
	} ) );
}

async function menus() {
	const navigation = async ( page ) => {
		await editor( page, '/wp-admin/site-editor.php?p=/navigation' );
		await page.locator( '.edit-site-layout__sidebar .block-editor-list-view-block-select-button' ).filter( { hasText: 'Services' } ).click();
		await page.getByRole( 'dialog' ).waitFor();
		await pause( page );
	};
	await picture( 'menu-1', () => admin( async ( page ) => {
		await navigation( page );
		return clip( page, 240, 250, 800, 400 );
	} ) );
	await picture( 'menu-2', () => admin( async ( page ) => {
		await navigation( page );
		await page.getByRole( 'dialog' ).getByRole( 'button', { name: 'Detach', exact: true } ).click();
		await pause( page, 3000 );
		const row = page.locator( '.edit-site-layout__sidebar tr' ).filter( { hasText: 'Services' } ).first();
		await row.hover();
		await row.getByRole( 'button', { name: /Options/ } ).click();
		await pause( page );
		return clip( page, 0, 0, DESKTOP, 430 );
	} ) );
}

async function studio() {
	const home = () => change( async ( page, rest ) => {
		const [ found ] = await rest( '/wp/v2/pages?slug=home' );
		const [ blog ] = await rest( '/wp/v2/pages?slug=blog' );
		await rest( '/wp/v2/settings', 'POST', { show_on_front: 'page', page_on_front: found.id, page_for_posts: blog.id } );
	} );
	const front = ( id ) => change( ( page, rest ) => rest( '/wp/v2/settings', 'POST', { show_on_front: 'page', page_on_front: id } ) );

	await picture( 'front-page-1', () => admin( async ( page ) => {
		await editor( page, '/wp-admin/post-new.php?post_type=page' );
		await noSidebar( page );
		await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).editPost( { title: 'Home' } ) );
		// With seven full pages to draw, the window Choose a pattern can open after the editor has settled.
		const close = page.locator( '.editor-start-page-options__modal' ).getByLabel( 'Close' );
		await close.click( { timeout: 30000 } ).catch( () => {} );
		await pause( page );
		await patternsTab( page, 'Base Layr' );
		return clip( page, 0, 64, 640, 532 );
	} ) );
	await picture( 'front-page-2', async () => {
		await change( ( page, rest ) => rest( '/wp/v2/settings', 'POST', { show_on_front: 'posts', page_on_front: 0, page_for_posts: 0 } ) );
		const taken = await admin( async ( page ) => {
			await page.goto( origin + '/wp-admin/options-reading.php' );
			await page.addStyleTag( { content: '#wpadminbar{display:none!important}html.wp-toolbar{padding-top:0!important}' } );
			await page.getByRole( 'radio', { name: /static page/ } ).check();
			await page.locator( '#page_on_front' ).selectOption( { label: 'Home' } );
			await page.locator( '#page_on_front' ).blur();
			const menus = await page.locator( '#page_for_posts' ).boundingBox();
			return clip( page, 160, 0, 640, Math.ceil( menus.y + menus.height ) + 24 );
		} );
		await home();
		return taken;
	} );
	await picture( 'front-page-3', async () => {
		const { id } = await publish( 'welcome', markup( 'hero' ), '' );
		await front( id );
		const taken = await guest( async ( page ) => {
			await show( page, '/' );
			const hero = await page.locator( 'main .is-style-frame' ).first().boundingBox();
			return clip( page, 0, 0, DESKTOP, Math.ceil( hero.y + hero.height ) + 40 );
		} );
		await home();
		return taken;
	} );
	await picture( 'blog-1.jpg', () => guest( async ( page ) => {
		await show( page, '/blog/' );
		const card = await page.locator( 'main .wp-block-post' ).first().boundingBox();
		return clip( page, 0, 0, DESKTOP, Math.ceil( card.y + card.height ) + 16 );
	} ) );
	await picture( 'small-screens-1.jpg', () => guest( async ( page ) => {
		await show( page, '/' );
		await page.getByRole( 'button', { name: 'Open menu' } ).click();
		await pause( page );
		return page.screenshot();
	}, 390, 844 ) );

	for ( const [ name, slug ] of [
		[ 'contact-1', 'faq' ], [ 'contact-2', 'contact' ], [ 'contact-3', 'newsletter' ], [ 'contact-4', 'cta' ],
		[ 'offer-1', 'bento' ], [ 'offer-2', 'feature-cards' ], [ 'offer-3', 'pricing' ], [ 'offer-4', 'comparison' ], [ 'offer-5', 'changelog' ],
		[ 'openings-1', 'hero' ], [ 'openings-2', 'hero-split' ],
		[ 'trust-1', 'stats' ], [ 'trust-2', 'logo-cloud' ], [ 'trust-3', 'testimonial-wall' ], [ 'trust-4', 'testimonial-large' ], [ 'trust-5', 'team' ],
	] ) {
		await picture( name, () => pattern( slug, { style: slug === 'newsletter' ? '#shot{padding-block:32px}' : '' } ) );
	}
	for ( const [ name, slug ] of [ [ 'offer-6', 'steps' ], [ 'pictures-1.jpg', 'text-picture' ], [ 'pictures-3.jpg', 'selected-work' ], [ 'pictures-4.jpg', 'latest-posts' ] ] ) {
		await picture( name, () => pattern( slug ) );
	}
	await picture( 'block-styles-2', () => pattern( 'components', { until: '#shot h2:has-text("Frames")' } ) );
	await picture( 'light-and-dark-2', async () => {
		const card = { width: 640, until: '#shot .is-style-card >> nth=1', gap: 16 };
		const sides = [ await pattern( 'hero', card ) ];
		await wear( 'Dark' );
		sides.push( await pattern( 'hero', card ) );
		await wear();
		const { height } = await sharp( sides[ 0 ] ).metadata();
		return sharp( { create: { width: 2608, height, channels: 3, background: '#ffffff' } } ).composite( sides.map( ( input, index ) => ( { input, left: index * 1328, top: 0 } ) ) ).png().toBuffer();
	} );
	await picture( 'palettes-2', async () => {
		const { id } = await publish( 'welcome', markup( 'hero' ), '' );
		await front( id );
		await wear( 'Blue' );
		const taken = await guest( async ( page ) => {
			await show( page, '/' );
			const buttons = await page.locator( 'main .wp-block-buttons' ).first().boundingBox();
			return clip( page, 0, 0, DESKTOP, Math.ceil( buttons.y + buttons.height ) + 32 );
		} );
		await wear();
		await home();
		return taken;
	} );
}

async function editors() {
	/** A new page with one pattern, added as a person adds it. */
	const withPattern = async ( page, pattern, title, { search = false } = {} ) => {
		await editor( page, '/wp-admin/post-new.php?post_type=page' );
		await noSidebar( page );
		await page.evaluate( ( value ) => {
			window.wp.data.dispatch( 'core/editor' ).editPost( { title: value } );
			const spacer = window.wp.blocks.createBlock( 'core/spacer', { height: '56px' } );
			window.wp.data.dispatch( 'core/block-editor' ).insertBlock( spacer );
			window.wp.data.dispatch( 'core/block-editor' ).selectBlock( spacer.clientId );
		}, title );
		// The window Choose a pattern can open late on the first editor of a site.
		await page.locator( '.editor-start-page-options__modal' ).getByLabel( 'Close' ).click( { timeout: 20000 } ).catch( () => {} );
		await patternsTab( page, 'Base Layr' );
		// The list draws its previews bit by bit, so a pattern far down is found by its name.
		if ( search ) {
			await page.getByRole( 'searchbox', { name: 'Search' } ).fill( pattern );
			await pause( page, 3000 );
		}
		await page.getByRole( 'option', { name: pattern, exact: true } ).click();
		await pause( page, 2500 );
		await page.getByRole( 'button', { name: 'Block Inserter', exact: true } ).click();
		await page.getByRole( 'button', { name: 'Dismiss this notice' } ).click();
		await pause( page );
	};
	const editPattern = async ( page ) => {
		const side = await sidebar( page, 'Block' );
		await side.getByRole( 'button', { name: 'Edit pattern' } ).click();
		await pause( page, 1500 );
		return side;
	};
	const deselect = ( page ) => page.evaluate( () => window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock() );
	const still = async ( page ) => {
		await page.mouse.move( 640, 880 );
		await pause( page, 1500 );
	};

	await picture( 'add-a-pattern-1', () => admin( async ( page ) => {
		await withPattern( page, 'Call to Action', 'Services' );
		await deselect( page );
		await still( page );
		return clip( page, 0, 64, DESKTOP, 620 );
	} ) );
	await picture( 'change-a-pattern-1', () => admin( async ( page ) => {
		await withPattern( page, 'Call to Action', 'Services' );
		await sidebar( page, 'Block' );
		await still( page );
		return clip( page, 0, 64, DESKTOP, 610 );
	} ) );
	await picture( 'change-a-pattern-2', () => admin( async ( page ) => {
		await withPattern( page, 'Call to Action', 'Services' );
		const side = await editPattern( page );
		await select( page, 'core/group' );
		await still( page );
		const box = await side.boundingBox();
		const end = await side.getByRole( 'radio', { name: 'Section, Inset' } ).boundingBox();
		return clip( page, box.x, 64, box.width, Math.ceil( end.y + end.height ) + 16 - 64 );
	} ) );
	await picture( 'block-styles-1', () => admin( async ( page ) => {
		await withPattern( page, 'Call to Action', 'Services' );
		const side = await editPattern( page );
		await select( page, 'core/button' );
		await still( page );
		const box = await side.boundingBox();
		const end = await side.getByRole( 'radio', { name: 'Link', exact: true } ).boundingBox();
		return clip( page, box.x, 64, box.width, Math.ceil( end.y + end.height ) + 16 - 64 );
	} ) );
	await picture( 'sections-1', () => admin( async ( page ) => {
		await withPattern( page, 'Feature Grid', 'Services' );
		const side = await editPattern( page );
		await select( page, 'core/group' );
		await side.getByRole( 'radio', { name: 'Section, Muted' } ).click();
		await still( page );
		return clip( page, 0, 64, DESKTOP, 618 );
	} ) );
	/** The block and its toolbar, with room around them. */
	const around = async ( page, ...locators ) => {
		const boxes = await Promise.all( locators.map( ( locator ) => locator.boundingBox() ) );
		const left = Math.floor( Math.min( ...boxes.map( ( { x } ) => x ) ) ) - 24;
		const top = Math.floor( Math.min( ...boxes.map( ( { y } ) => y ) ) ) - 24;
		return clip( page, left, top, Math.ceil( Math.max( ...boxes.map( ( { x, width } ) => x + width ) ) ) + 24 - left, Math.ceil( Math.max( ...boxes.map( ( { y, height } ) => y + height ) ) ) + 24 - top );
	};
	const toolbar = ( page ) => page.getByRole( 'toolbar', { name: 'Block tools' } );
	await picture( 'pictures-2', () => admin( async ( page ) => {
		await withPattern( page, 'Text and Picture', 'Services', { search: true } );
		await editPattern( page );
		await select( page, 'core/media-text' );
		await still( page );
		await toolbar( page ).getByRole( 'button', { name: 'Show media on left' } ).hover();
		await pause( page );
		return around( page, page.getByRole( 'tooltip' ), toolbar( page ), canvas( page ).locator( '.wp-block-media-text' ) );
	} ) );
	await picture( 'pictures-5', () => admin( async ( page ) => {
		await withPattern( page, 'Text and Picture', 'Services', { search: true } );
		// The editor leaves an empty line in the text while this block is selected, so the picture goes left and the text stays out of the crop.
		await select( page, 'core/media-text' );
		await page.evaluate( () => {
			const store = window.wp.data.select( 'core/block-editor' );
			window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( store.getSelectedBlockClientId(), { mediaPosition: 'left' } );
		} );
		await canvas( page ).locator( '.wp-block-media-text img' ).click();
		await page.mouse.move( 1270, 890 );
		await pause( page, 3000 );
		return around( page, toolbar( page ), canvas( page ).locator( '.wp-block-media-text__media' ) );
	} ) );
	await picture( 'page-title-1', () => admin( async ( page ) => {
		await editor( page, '/wp-admin/post-new.php?post_type=page' );
		await page.evaluate( () => {
			window.wp.data.dispatch( 'core/editor' ).editPost( { title: 'Services' } );
			window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( [ window.wp.blocks.createBlock( 'core/spacer', { height: '700px' } ), ...window.wp.blocks.parse( '<!-- wp:pattern {"slug":"base-layr/hero-split"} /-->' ) ], 0, '', false );
		} );
		await pause( page, 2000 );
		await deselect( page );
		const side = await sidebar( page, 'Page' );
		await side.getByRole( 'button', { name: /Template/ } ).first().click();
		await page.locator( '.components-popover' ).getByRole( 'combobox' ).click();
		await page.getByRole( 'option', { name: 'Page, No Title' } ).hover();
		await pause( page );
		return clip( page, 640, 64, 640, 532 );
	} ) );

	const resetHeader = () => change( ( page, rest ) => rest( '/wp/v2/template-parts/base-layr//header?force=true', 'DELETE' ).catch( () => {} ) );
	/** Saves the header with another Site Logo block, or with none. In the editor the block draws a gray box when there is no logo. */
	const logoBlock = ( block ) => change( async ( page, rest ) => {
		const { content } = await rest( '/wp/v2/template-parts/base-layr//header?context=edit' );
		await rest( '/wp/v2/template-parts/base-layr//header', 'POST', { content: content.raw.replace( /<!-- wp:site-logo[^>]*\/-->/, block ) } );
	} );
	// Without a width, a square logo leaves a gap in the editor that the site does not have. 36 is the height it has there.
	const LOGO = '<!-- wp:site-logo {"width":36} /-->';

	await logo( true );
	await logoBlock( LOGO );
	await picture( 'name-and-logo-1', () => admin( async ( page ) => {
		await editor( page, '/wp-admin/site-editor.php?p=/identity' );
		await pause( page, 3000 );
		return clip( page, 300, 16, 964, 540 );
	} ) );
	await logo( false );
	await logoBlock( '' );
	await picture( 'templates-1', () => admin( async ( page ) => {
		await editor( page, '/wp-admin/site-editor.php?p=/template' );
		await pause( page, 8000 );
		const rows = await page.locator( '.dataviews-view-grid__card' ).evaluateAll( ( cards ) => cards.slice( 0, 6 ).map( ( card ) => card.getBoundingClientRect().bottom ) );
		return clip( page, 300, 16, 964, Math.ceil( Math.max( ...rows ) ) );
	}, 1400 ) );
	const part = async ( page, slug ) => {
		await editor( page, `/wp-admin/site-editor.php?p=/wp_template_part/base-layr//${ slug }&canvas=edit` );
		const side = await sidebar( page );
		await pause( page, 5000 );
		return side;
	};
	await resetHeader();
	await logo( true );
	await logoBlock( LOGO );
	await picture( 'header-1', () => admin( async ( page ) => {
		const side = await part( page, 'header' );
		await side.getByRole( 'option', { name: 'Header with a Button' } ).hover();
		await pause( page );
		return clip( page, 0, 64, 1440, 436 );
	}, 600, 1440 ) );
	await picture( 'logo-size-1', () => admin( async ( page ) => {
		await part( page, 'header' );
		await select( page, 'core/site-logo' );
		// Twice the height a logo has without a width, so that the change is easy to see.
		await page.evaluate( () => {
			const store = window.wp.data.select( 'core/block-editor' );
			window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( store.getSelectedBlockClientId(), { width: 72 } );
		} );
		const side = await sidebar( page, 'Block' );
		await pause( page, 1500 );
		const end = await side.getByText( 'Image width' ).boundingBox();
		return clip( page, 0, 64, 1440, Math.ceil( end.y ) + 72 - 64 );
	}, 640, 1440 ) );
	await resetHeader();
	await logo( false );
	await picture( 'footer-1', () => admin( async ( page ) => {
		await part( page, 'footer' );
		return clip( page, 0, 64, 1440, 516 );
	}, 660, 1440 ) );

	/** Saves the header as a person does: picks the other design and types the news. */
	const changeHeader = () => admin( async ( page ) => {
		const side = await part( page, 'header' );
		await side.getByRole( 'option', { name: 'Header with a Button' } ).click();
		await pause( page, 2000 );
		await page.evaluate( async () => {
			const { select, dispatch } = window.wp.data;
			const store = select( 'core/block-editor' );
			const news = store.getClientIdsWithDescendants().find( ( id ) => store.getBlockName( id ) === 'core/paragraph' );
			dispatch( 'core/block-editor' ).updateBlockAttributes( news, { content: 'We are open to visitors on Fridays. <a href="/contact/">Plan your visit</a>' } );
			const button = store.getClientIdsWithDescendants().find( ( id ) => store.getBlockName( id ) === 'core/button' );
			dispatch( 'core/block-editor' ).updateBlockAttributes( button, { url: '/contact/' } );
			await dispatch( 'core' ).saveEditedEntityRecord( 'postType', 'wp_template_part', 'base-layr//header' );
		} );
		await pause( page, 2000 );
	} );
	if ( [ 'header-2', 'reset-1' ].some( wanted ) ) {
		await changeHeader();
		await logo( true );
		await picture( 'header-2', () => guest( async ( page ) => {
			await show( page, '/' );
			const box = await page.locator( 'header' ).first().boundingBox();
			return clip( page, 0, 0, DESKTOP, Math.ceil( box.height ) );
		} ) );
		await logo( false );
		await logoBlock( '' );
		await picture( 'reset-1', () => admin( async ( page ) => {
			await editor( page, '/wp-admin/site-editor.php?p=/pattern&postType=wp_template_part' );
			await pause( page, 5000 );
			const card = page.locator( '.dataviews-view-grid__card' ).filter( { has: page.getByText( 'Header', { exact: true } ) } );
			await card.hover();
			await card.getByRole( 'button', { name: 'Actions' } ).click();
			await page.getByRole( 'menuitem', { name: 'Reset' } ).hover();
			await pause( page );
			return clip( page, 0, 16, DESKTOP, 624 );
		} ) );
		await resetHeader();
	}
	await logoBlock( '' );
	await picture( 'light-and-dark-1', () => admin( async ( page ) => {
		await editor( page, '/wp-admin/site-editor.php?p=/styles' );
		await page.getByRole( 'button', { name: 'Browse styles' } ).click();
		await pause( page, 5000 );
		await page.getByRole( 'button', { name: 'Dark', exact: true } ).or( page.getByRole( 'option', { name: 'Dark', exact: true } ) ).first().click();
		await pause( page, 4000 );
		return clip( page, 300, 16, 964, 500 );
	} ) );
	const palette = async ( page ) => {
		await editor( page, '/wp-admin/site-editor.php?p=/styles' );
		await page.getByRole( 'button', { name: 'Colors', exact: true } ).click();
		await page.getByRole( 'button', { name: /Edit palette/ } ).click();
		await pause( page, 4000 );
	};
	await picture( 'palettes-1', () => admin( async ( page ) => {
		await palette( page );
		await page.getByRole( 'option', { name: 'Blue', exact: true } ).or( page.getByRole( 'button', { name: 'Blue', exact: true } ) ).first().hover();
		await pause( page );
		return clip( page, 300, 16, 964, 680 );
	} ) );
	await picture( 'your-own-color-1', () => admin( async ( page ) => {
		await palette( page );
		await page.getByRole( 'button', { name: 'Primary', exact: true } ).or( page.getByRole( 'option', { name: 'Primary', exact: true } ) ).first().click();
		// The picker cannot read the theme's colors, so it starts black. Type a color.
		await page.locator( '.components-popover' ).last().getByRole( 'textbox' ).fill( '1f6f7f' );
		await pause( page, 1500 );
		return clip( page, 0, 16, 680, 680 );
	} ) );
	await resetHeader();
}

async function shop() {
	const front = ( id ) => change( ( page, rest ) => rest( '/wp/v2/settings', 'POST', { show_on_front: 'page', page_on_front: id } ) );
	const home = () => change( async ( page, rest ) => {
		const [ found ] = await rest( '/wp/v2/pages?slug=home' );
		await rest( '/wp/v2/settings', 'POST', { show_on_front: 'page', page_on_front: found.id } );
	} );
	const whole = async ( page, path ) => {
		await show( page, path );
		return page.screenshot( { fullPage: true } );
	};

	/** The search box, with something of each kind in it. */
	const search = async ( page ) => {
		await show( page, '/' );
		await page.addStyleTag( { content: 'input{caret-color:transparent!important}' } );
		await page.locator( 'header [data-base-layr-search]' ).click();
		await page.keyboard.type( 'audit', { delay: 60 } );
		await page.locator( 'dialog[open]' ).getByText( 'Site audit' ).waitFor();
		await pause( page );
	};
	await picture( 'header-3.jpg', () => guest( async ( page ) => {
		await search( page );
		const box = await page.locator( 'dialog[open]' ).boundingBox();
		return clip( page, 0, 0, DESKTOP, Math.ceil( box.y + box.height ) + 64 );
	} ) );
	await picture( 'header-4.jpg', () => visit( 390, 844, 2, async ( page, context ) => {
		await context.clearCookies();
		await context.addCookies( [ { name: 'playground_auto_login_already_happened', value: '1', url: origin } ] );
		// The button that closes the box is another one on a touch screen.
		await ( await context.newCDPSession( page ) ).send( 'Emulation.setTouchEmulationEnabled', { enabled: true } );
		await search( page );
		return page.screenshot();
	} ) );
	await picture( 'set-up-1', () => guest( async ( page ) => {
		await show( page, '/' );
		const box = await page.locator( 'header' ).first().boundingBox();
		return clip( page, 0, 0, DESKTOP, Math.ceil( box.height ) );
	} ) );
	await picture( 'set-up-2.jpg', () => guest( async ( page ) => {
		await show( page, '/shop/' );
		const card = await page.locator( 'main .wc-block-product-template > li' ).nth( 3 ).boundingBox();
		return clip( page, 0, 0, DESKTOP, Math.ceil( card.y + card.height ) + 16 );
	} ) );
	await picture( 'shop-front-page-1.jpg', async () => {
		const { id } = await publish( 'shop-home', markup( 'shop-home' ) );
		await front( id );
		const taken = await guest( ( page ) => whole( page, '/' ) );
		await home();
		return taken;
	} );
	await picture( 'shop-sections-1.jpg', () => pattern( 'shop-product-hero' ) );
	await picture( 'shop-sections-2.jpg', () => pattern( [ 'shop-categories', 'shop-reviews' ] ) );

	const visibility = async ( page, choice, save ) => {
		await page.goto( origin + '/wp-admin/admin.php?page=wc-settings&tab=site-visibility' );
		await page.addStyleTag( { content: '#wpadminbar{display:none!important}html.wp-toolbar{padding-top:0!important}' } );
		await page.getByRole( 'radio', { name: choice } ).check();
		if ( save ) {
			if ( await page.getByRole( 'radio', { name: /^Coming soon/ } ).isChecked() ) {
				await page.getByRole( 'checkbox', { name: /Apply to store pages only/ } ).uncheck();
			}
			await page.getByRole( 'button', { name: 'Save changes' } ).click();
			const confirm = page.getByRole( 'dialog' ).getByRole( 'button', { name: 'Switch' } );
			if ( await confirm.waitFor( { timeout: 3000 } ).then( () => true, () => false ) ) {
				await confirm.click();
			}
			await pause( page, 8000 );
		}
	};
	if ( [ 'open-to-visitors-1', 'open-to-visitors-2' ].some( wanted ) ) {
		await admin( ( page ) => visibility( page, /^Coming soon/, true ) );
		await picture( 'open-to-visitors-1', () => guest( ( page ) => whole( page, '/' ) ) );
		await picture( 'open-to-visitors-2', () => admin( async ( page ) => {
			await visibility( page, /^Live/, false );
			await page.mouse.move( 900, 700 );
			await pause( page );
			const first = await page.getByRole( 'radio', { name: /^Coming soon/ } ).boundingBox();
			const last = await page.getByRole( 'button', { name: 'Save changes' } ).boundingBox();
			return clip( page, 170, Math.floor( first.y ) - 20, 700, Math.ceil( last.y + last.height - first.y ) + 40 );
		} ) );
		await admin( ( page ) => visibility( page, /^Live/, true ) );
	}

	await picture( 'filters-1', () => admin( async ( page ) => {
		await editor( page, '/wp-admin/site-editor.php?p=/wp_template/base-layr//archive-product&canvas=edit' );
		await pause( page, 8000 );
		await page.getByRole( 'button', { name: 'Document Overview', exact: true } ).click();
		const choose = async ( name ) => {
			await page.evaluate( ( type ) => {
				const store = window.wp.data.select( 'core/block-editor' );
				const id = store.getClientIdsWithDescendants().find( ( item ) => store.getBlockName( item ) === type && ( type !== 'core/columns' || store.getBlockAttributes( item ).metadata ) );
				window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id );
			}, name );
			await pause( page, 1500 );
		};
		await choose( 'core/columns' );
		await page.locator( '.interface-complementary-area' ).getByRole( 'button', { name: 'Edit pattern' } ).click();
		await pause( page, 2000 );
		await choose( 'woocommerce/product-filters' );
		await canvas( page ).locator( '.wp-block-woocommerce-product-filters' ).locator( 'button[aria-label="Add block"], .block-editor-button-block-appender' ).last().click();
		await page.getByRole( 'searchbox', { name: 'Search' } ).fill( 'Size' );
		await page.getByRole( 'option', { name: 'Size Filter' } ).click();
		await pause( page, 5000 );
		await canvas( page ).locator( 'html' ).evaluate( ( html ) => html.ownerDocument.defaultView.scrollTo( 0, 0 ) );
		await pause( page );
		const added = await canvas( page ).locator( '.wp-block-woocommerce-product-filters > *' ).last().boundingBox();
		return clip( page, 0, 64, 1440, Math.ceil( added.y + added.height ) + 40 - 64 );
	}, 1800, 1440 ) );
}

const SITE_PICTURES = [
	[ 'new', [ 'install-', 'update-' ], fresh ],
	[ 'pages', [ 'menu-' ], menus ],
	[ 'studio', [ 'pictures-', 'front-page-', 'blog-', 'small-screens-', 'contact-', 'offer-', 'openings-', 'trust-', 'block-styles-', 'light-and-dark-', 'palettes-', 'add-a-pattern-', 'change-a-pattern-', 'sections-', 'page-title-', 'name-and-logo-', 'templates-', 'header-', 'logo-size-', 'footer-', 'reset-', 'light-and-dark-1', 'palettes-1', 'your-own-color-', 'block-styles-1' ], async () => {
		await studio();
		await editors();
	} ],
	[ 'shop', [ 'header-3', 'header-4', 'set-up-', 'shop-front-page-', 'shop-sections-', 'open-to-visitors-', 'filters-' ], shop ],
];
for ( const [ name, names, take ] of SITE_PICTURES ) {
	if ( only.length && ! only.some( ( word ) => names.some( ( start ) => start.startsWith( word ) || word.startsWith( start ) ) ) ) {
		continue;
	}
	await open( SITES[ name ], mounts );
	await take();
	await close();
}
finish( failed );
