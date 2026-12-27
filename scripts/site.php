<?php
/**
 * What the pictures of Base Layr need, on a throwaway site. A must-use plugin, loaded by scripts/take-base-layr-pictures.mjs.
 */

add_action(
	'admin_head',
	function () {
		remove_all_actions( 'admin_notices' );
		remove_all_actions( 'all_admin_notices' );
	},
	1
);

// Reviewers have no account and no picture. Their initials stand in, so that no avatar is empty.
add_filter(
	'pre_get_avatar_data',
	function ( $args, $who ) {
		// The reviews block asks with the email address alone.
		if ( is_string( $who ) && ! get_user_by( 'email', $who ) ) {
			$found = get_comments( array( 'author_email' => $who, 'number' => 1, 'type' => 'review' ) );
			$who   = $found ? $found[0] : $who;
		}
		if ( ! $who instanceof WP_Comment || $who->user_id ) {
			return $args;
		}
		$initials = implode( '', array_map( fn( $word ) => mb_substr( $word, 0, 1 ), explode( ' ', $who->comment_author ) ) );
		// A file, because the REST API drops data: addresses.
		$uploads = wp_upload_dir();
		$name    = '/initials-' . sanitize_title( $initials ) . '.svg';
		file_put_contents( $uploads['basedir'] . $name, '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#e5e5e5"/><text x="48" y="60" text-anchor="middle" font-family="system-ui,sans-serif" font-size="34" fill="#404040">' . esc_html( $initials ) . '</text></svg>' );
		$args['url'] = $uploads['baseurl'] . $name;
		return $args;
	},
	20,
	2
);

/**
 * A business that is not named after the theme, with the menu the pictures show.
 */
function base_layr_site_setup( $title, $menu ) {
	update_option( 'blogname', $title );
	update_option( 'permalink_structure', '/%postname%/' );
	update_option( 'woocommerce_allow_tracking', 'no' );
	update_option( 'woocommerce_show_marketplace_suggestions', 'no' );
	// The editor shows who writes a page. The demo's founder has a photo.
	$founder = get_user_by( 'login', 'dana' );
	if ( $founder ) {
		wp_update_user( array( 'ID' => 1, 'display_name' => $founder->display_name, 'first_name' => $founder->first_name, 'last_name' => $founder->last_name ) );
		update_user_meta( 1, 'simple_local_avatar', get_user_meta( $founder->ID, 'simple_local_avatar', true ) );
	}
	if ( ! $menu ) {
		return;
	}
	$links = '';
	foreach ( $menu as $label ) {
		$page = get_page_by_path( sanitize_title( $label ) );
		if ( 'Shop' === $label ) {
			$page = get_post( get_option( 'woocommerce_shop_page_id' ) );
		}
		$links .= '<!-- wp:navigation-link ' . wp_json_encode( array( 'label' => $label, 'type' => 'page', 'id' => $page->ID, 'url' => get_permalink( $page ), 'kind' => 'post-type' ), JSON_UNESCAPED_SLASHES ) . ' /-->';
	}
	$navigation = get_posts( array( 'post_type' => 'wp_navigation', 'name' => 'primary' ) );
	wp_update_post( wp_slash( array( 'ID' => $navigation[0]->ID, 'post_content' => $links ) ) );
}

/**
 * A new site whose menu still lists its pages.
 */
function base_layr_site_pages( $titles ) {
	wp_update_post( array( 'ID' => get_page_by_path( 'sample-page' )->ID, 'post_status' => 'draft' ) );
	foreach ( $titles as $order => $title ) {
		wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => $title, 'menu_order' => $order, 'post_author' => 1 ) );
	}
}

/**
 * Sizes for the handbook, and one more attribute before it, so that the shop's three filters leave Size to be added.
 */
function base_layr_site_attributes() {
	foreach ( array( 'language' => 'Language', 'size' => 'Size' ) as $slug => $name ) {
		wc_create_attribute( array( 'name' => $name, 'slug' => $slug ) );
		register_taxonomy( 'pa_' . $slug, array( 'product' ) );
	}
	$product = wc_get_product( get_page_by_path( 'handover-handbook', OBJECT, 'product' )->ID );
	$attribute = new WC_Product_Attribute();
	$attribute->set_id( wc_attribute_taxonomy_id_by_name( 'size' ) );
	$attribute->set_name( 'pa_size' );
	$attribute->set_visible( true );
	$attribute->set_options( array_map( fn( $term ) => wp_insert_term( $term, 'pa_size' )['term_id'], array( 'Pocket', 'Desk' ) ) );
	$product->set_attributes( array_merge( $product->get_attributes(), array( 'pa_size' => $attribute ) ) );
	$language = new WC_Product_Attribute();
	$language->set_id( wc_attribute_taxonomy_id_by_name( 'language' ) );
	$language->set_name( 'pa_language' );
	$language->set_visible( true );
	$language->set_options( array( wp_insert_term( 'English', 'pa_language' )['term_id'] ) );
	$product->set_attributes( array_merge( $product->get_attributes(), array( 'pa_language' => $language, 'pa_size' => $attribute ) ) );
	$product->save();
}
