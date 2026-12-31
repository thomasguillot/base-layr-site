import { defineSite } from 'documentation-site/config';

// The name, the address, the tagline and the port are in family.json, which the other sites have too.
export default defineSite( {
	slug: 'base-layr',
	repository: 'https://github.com/thomasguillot/base-layr',
	// "only" keeps a browser that forces dark mode from repainting a light design.
	scheme: 'only light',
	social: 'Base Layr: The parts of a product site, above cards with a schedule, an invoice and figures',
	readers: 'For the people who fill the pages, and for those who build on the theme.',
	alone: 'It works without WooCommerce. The shop needs WooCommerce 11.4 or later.',
	license: 'GPL',
	free: true,
	avoid: [ '—' ],
	everything: 'Every style, pattern and template is in the theme.',
	note: 'The companies and products on these pages are made up.',
	menu: { text: 'Styles', href: '/styles/light-and-dark/' },
	sources: {
		'base-layr': { repository: 'https://github.com/thomasguillot/base-layr.git', ref: '1.1.1' },
	},
	demos: [ { blueprint: 'blueprint.json' } ],
	// The static copy of the demo was under /demo/.
	moved: { '/demo': '/', '/demo/*': '/' },
	// What the home page shows of the theme: live parts, and patterns as pictures with the most useful first.
	parts: {
		stage: [ { pattern: 'hero', select: [ '.is-style-frame' ] } ],
		pictures: [
			{ pattern: 'hero-split', text: 'Say what the product is, beside a picture of it.', href: '/patterns/openings/' },
			{ pattern: 'bento', text: 'Show what it does, one card for each feature.', href: '/patterns/offer/' },
			{ pattern: 'pricing', text: 'Put your plans side by side, with one picked out.', href: '/patterns/offer/' },
			{ pattern: 'selected-work', text: 'Show your projects with large pictures.', href: '/patterns/pictures/' },
			{ pattern: 'testimonial-wall', text: 'Let customers say it.', href: '/patterns/trust/' },
			{ pattern: 'page-event', text: 'Start a whole page for one event and its dates.', href: '/patterns/event-page/' },
		],
	},
	docs: [
		{
			title: 'Getting started',
			pages: [
				{ text: 'Install the theme', href: '/getting-started/install/', doc: 'getting-started/install.md', keywords: 'download upload activate requirements demo' },
				{ text: 'Add your name and logo', href: '/getting-started/name-and-logo/', doc: 'getting-started/name-and-logo.md', keywords: 'title tagline icon' },
				{ text: 'Build your front page', href: '/getting-started/front-page/', doc: 'getting-started/front-page.md', keywords: 'homepage static page patterns' },
				{ text: 'Set up your menu', href: '/getting-started/menu/', doc: 'getting-started/menu.md', keywords: 'navigation links' },
			],
		},
		{
			title: 'Guides',
			pages: [
				{ text: 'Give your posts a page', href: '/guides/blog/', doc: 'guides/blog.md', keywords: 'posts page news' },
				{ text: 'Hide the title of a page', href: '/guides/page-title/', doc: 'guides/page-title.md', keywords: 'heading no title template' },
				{ text: 'Change the header', href: '/guides/header/', doc: 'guides/header.md', keywords: 'button announcement search' },
				{ text: 'Change the footer', href: '/guides/footer/', doc: 'guides/footer.md', keywords: 'credit columns' },
				{ text: 'Make your logo larger', href: '/guides/logo-size/', doc: 'guides/logo-size.md', keywords: 'width drop site title' },
				{ text: 'Change the menu on phones', href: '/guides/small-screens/', doc: 'guides/small-screens.md', keywords: 'mobile sheet overlay navigation' },
				{ text: 'Change a template', href: '/guides/templates/', doc: 'guides/templates.md', keywords: 'layout single archive' },
				{ text: 'Undo your changes', href: '/guides/reset/', doc: 'guides/reset.md', keywords: 'clear customizations restore' },
				{ text: 'Update the theme', href: '/guides/update/', doc: 'guides/update.md', keywords: 'version zip replace' },
				{ text: 'Common problems', href: '/guides/problems/', doc: 'guides/problems.md', keywords: 'help fix wrong' },
				{ text: 'Accessibility', href: '/guides/accessibility/', doc: 'guides/accessibility.md', keywords: 'wcag contrast keyboard screen reader' },
			],
		},
		{
			title: 'Styles',
			pages: [
				{ text: 'Light or dark, and corners', href: '/styles/light-and-dark/', doc: 'styles/light-and-dark.md', keywords: 'mode sharp round dark' },
				{ text: 'Pick a palette', href: '/styles/palettes/', doc: 'styles/palettes.md', keywords: 'colors gray accent blue violet rose red orange emerald' },
				{ text: 'Use your own color', href: '/styles/your-own-color/', doc: 'styles/your-own-color.md', keywords: 'brand primary button' },
				{ text: 'Color one section', href: '/styles/sections/', doc: 'styles/sections.md', keywords: 'inverted muted inset background' },
				{ text: 'Style one block', href: '/styles/block-styles/', doc: 'styles/block-styles.md', keywords: 'card badge button table alert' },
			],
		},
		{
			title: 'Patterns',
			pages: [
				{ text: 'Add a pattern', href: '/patterns/add-a-pattern/', doc: 'patterns/add-a-pattern.md', keywords: 'inserter section full page choose a pattern home about services work pricing contact event' },
				{ text: 'Change a pattern', href: '/patterns/change-a-pattern/', doc: 'patterns/change-a-pattern.md', keywords: 'text image move remove' },
				{ text: 'Openings', href: '/patterns/openings/', doc: 'patterns/openings.md', keywords: 'hero centered split' },
				{ text: 'What you offer', href: '/patterns/offer/', doc: 'patterns/offer.md', keywords: 'bento features steps process pricing comparison changelog' },
				{ text: 'Pictures and posts', href: '/patterns/pictures/', doc: 'patterns/pictures.md', keywords: 'image photo text and picture selected work portfolio projects latest posts replace placeholder mockup' },
				{ text: 'Why to trust you', href: '/patterns/trust/', doc: 'patterns/trust.md', keywords: 'stats testimonials team logos' },
				{ text: 'Contact and sign-up', href: '/patterns/contact/', doc: 'patterns/contact.md', keywords: 'faq newsletter call to action' },
				{ text: 'Change event dates', href: '/patterns/event-page/', doc: 'patterns/event-page.md', keywords: 'event page date add remove cross out sold out tickets play workshop market open day' },
			],
		},
		{
			title: 'Shop',
			pages: [
				{ text: 'Set up the shop', href: '/shop/set-up/', doc: 'shop/set-up.md', keywords: 'woocommerce install products' },
				{ text: 'Open the shop to visitors', href: '/shop/open-to-visitors/', doc: 'shop/open-to-visitors.md', keywords: 'coming soon live visibility' },
				{ text: 'Make the shop your front page', href: '/shop/shop-front-page/', doc: 'shop/shop-front-page.md', keywords: 'homepage store landing story index letter price list newest' },
				{ text: 'Shop sections', href: '/shop/shop-sections/', doc: 'shop/shop-sections.md', keywords: 'featured best sellers categories reviews sale' },
				{ text: 'Add a product filter', href: '/shop/filters/', doc: 'shop/filters.md', keywords: 'attribute size color' },
			],
		},
		{
			title: 'Developers',
			pages: [
				{ text: 'How the theme is built', href: '/developers/structure/', doc: 'developers/structure.md', keywords: 'files scripts generated' },
				{ text: 'Make the zip', href: '/developers/make-the-zip/', doc: 'developers/make-the-zip.md', keywords: 'build archive release' },
				{ text: 'Make a child theme', href: '/developers/child-theme/', doc: 'developers/child-theme.md', keywords: 'css functions override' },
				{ text: 'Add a palette', href: '/developers/new-palette/', doc: 'developers/new-palette.md', keywords: 'color json contrast' },
				{ text: 'Add a style or block style', href: '/developers/new-style/', doc: 'developers/new-style.md', keywords: 'variation json' },
				{ text: 'Add a pattern to the theme', href: '/developers/new-pattern/', doc: 'developers/new-pattern.md', keywords: 'php register' },
			],
		},
		{
			title: 'Project',
			pages: [
				{ text: 'Changelog', href: '/changelog/', doc: '../readme.txt', keywords: 'version release' },
			],
		},
	],
} );
