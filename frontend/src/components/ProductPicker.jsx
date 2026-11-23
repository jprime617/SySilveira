import Picker from './Picker';
import { searchProducts } from '../utils/search';
import { formatStock } from '../utils/stockFormatter';
import { formatBRL } from '../utils/money';
import { readJson, writeJson } from '../utils/storage';

const RECENT_KEY = '@SySilveira:recentProducts';

const ProductPicker = ({ products, selected, onSelect, clientPrices = [], blockOutOfStock = false, inputRef, placeholder = 'Busque por nome ou SKU', autoFocus }) => {
  const search = (items, query) => {
    if (query.trim()) return searchProducts(items, query);
    const recent = readJson(RECENT_KEY, []);
    const position = (p) => { const i = recent.indexOf(p.id); return i < 0 ? recent.length : i; };
    return [...searchProducts(items, '')].sort((a, b) => position(a) - position(b));
  };

  const choose = (product) => {
    writeJson(RECENT_KEY, [product.id, ...readJson(RECENT_KEY, []).filter((id) => id !== product.id)].slice(0, 15));
    onSelect(product);
  };

  return (
    <Picker
      items={products}
      selected={selected}
      getLabel={(p) => p.name}
      search={search}
      onSelect={choose}
      isDisabled={(p) => blockOutOfStock && Number(p.stock_quantity) <= 0}
      placeholder={placeholder}
      ariaLabel="Buscar produto"
      inputRef={inputRef}
      autoFocus={autoFocus}
      renderItem={(p) => {
        const agreed = clientPrices.find((c) => c.product_id === p.id);
        return (
          <div className="product-option">
            <span className="product-option-name">{p.name}<small>{p.sku}</small></span>
            <span className={Number(p.stock_quantity) > 0 ? '' : 'out-of-stock'}>{formatStock(p.stock_quantity, p.units_per_bale)}</span>
            <span className={agreed ? 'agreed-price' : ''}>{formatBRL(agreed ? agreed.agreed_price : p.base_price)}/fardo</span>
            <span>{p.sell_by_unit ? `${formatBRL(p.unit_price)}/un.` : 'Só fardo'}</span>
          </div>
        );
      }}
    />
  );
};

export default ProductPicker;
