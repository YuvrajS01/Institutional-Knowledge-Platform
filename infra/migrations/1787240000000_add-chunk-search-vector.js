/**
 * @file Make the text of documents searchable by keyword.
 *
 * `documents.search_vector` only covers the title, slug and type, so a word that
 * appears only inside a document could not be found. This adds the same kind of
 * index over each chunk's content. The column is generated, so existing chunks
 * are covered without a backfill.
 *
 * @type {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE document_chunks
    ADD COLUMN search_vector tsvector
    GENERATED ALWAYS AS (to_tsvector('english'::regconfig, content)) STORED;
  `);
  pgm.createIndex('document_chunks', 'search_vector', {
    name: 'document_chunks_search_vector_idx',
    method: 'gin',
  });
};

/**
 * @type {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropIndex('document_chunks', 'search_vector', {
    name: 'document_chunks_search_vector_idx',
    ifExists: true,
  });
  pgm.dropColumn('document_chunks', 'search_vector');
};
