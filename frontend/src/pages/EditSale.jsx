import { useParams } from 'react-router-dom';
import SaleEditor from '../components/SaleEditor';

const EditSale = () => {
  const { id } = useParams();
  return <SaleEditor key={id} saleId={id} />;
};

export default EditSale;
