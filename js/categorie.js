// Categorie di partenza. L'utente può modificarle nelle impostazioni:
// quelle salvate nel database sostituiscono queste.

export const ID_ALTRO = 'altro';

export const CATEGORIE_PREDEFINITE = [
  { id: 'spesa', nome: 'Spesa alimentare', icona: '🛒', colore: '#2F8F4E',
    parole: ['supermercato', 'spesa', 'alimentari', 'esselunga', 'coop', 'conad', 'carrefour', 'lidl', 'eurospin', 'penny', 'aldi', 'frutta', 'verdura', 'pane', 'latte', 'panificio', 'macelleria', 'pescheria', 'fornaio', 'mercato', 'uova', 'pasta'] },
  { id: 'bar', nome: 'Bar e caffè', icona: '☕', colore: '#8A5A2B',
    parole: ['bar', 'caffe', 'caffè', 'cappuccino', 'cornetto', 'brioche', 'colazione', 'aperitivo', 'spritz', 'pasticceria', 'gelato', 'gelateria', 'tè', 'birra', 'cocktail'] },
  { id: 'ristoranti', nome: 'Ristoranti', icona: '🍝', colore: '#C0392B',
    parole: ['ristorante', 'pizza', 'pizze', 'pizzeria', 'trattoria', 'osteria', 'cena', 'pranzo', 'sushi', 'kebab', 'panino', 'piadina', 'mcdonald', 'burger', 'hamburger', 'asporto', 'deliveroo', 'glovo', 'just eat', 'poke'] },
  { id: 'trasporti', nome: 'Trasporti e carburante', icona: '⛽', colore: '#1F6FB2',
    parole: ['benzina', 'gasolio', 'diesel', 'carburante', 'rifornimento', 'distributore', 'autostrada', 'pedaggio', 'telepass', 'parcheggio', 'treno', 'trenitalia', 'italo', 'autobus', 'bus', 'metro', 'metropolitana', 'tram', 'taxi', 'uber', 'meccanico', 'gomme', 'bollo auto', 'lavaggio auto', 'monopattino'] },
  { id: 'casa', nome: 'Casa e bollette', icona: '🏠', colore: '#6D4BB8',
    parole: ['bolletta', 'bollette', 'luce', 'gas', 'acqua', 'affitto', 'condominio', 'internet', 'telefono', 'ricarica', 'mutuo', 'tari', 'pulizie', 'detersivi', 'ferramenta', 'ikea', 'elettricista', 'idraulico'] },
  { id: 'salute', nome: 'Salute e farmacia', icona: '💊', colore: '#0E8A87',
    parole: ['farmacia', 'farmaci', 'farmaco', 'medicine', 'medicina', 'medico', 'visita', 'dentista', 'ticket', 'analisi', 'ottico', 'occhiali', 'parafarmacia', 'fisioterapista'] },
  { id: 'abbigliamento', nome: 'Abbigliamento', icona: '👕', colore: '#B8336A',
    parole: ['vestiti', 'vestito', 'maglia', 'maglietta', 'pantaloni', 'scarpe', 'giacca', 'giubbotto', 'camicia', 'abbigliamento', 'felpa', 'jeans', 'calze', 'cappotto', 'borsa', 'zara'] },
  { id: 'svago', nome: 'Svago e tempo libero', icona: '🎬', colore: '#C77700',
    parole: ['cinema', 'teatro', 'concerto', 'libro', 'libri', 'netflix', 'spotify', 'palestra', 'videogioco', 'museo', 'mostra', 'viaggio', 'hotel', 'albergo', 'partita', 'stadio', 'discoteca', 'piscina', 'biglietto concerto'] },
  { id: 'regali', nome: 'Regali', icona: '🎁', colore: '#D1495B',
    parole: ['regalo', 'regali', 'compleanno', 'fiori', 'matrimonio', 'battesimo', 'anniversario'] },
  { id: ID_ALTRO, nome: 'Altro', icona: '📦', colore: '#6B7280', parole: [] },
];
