import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { Card, PageHeader } from '../components/ui';
import SagDeliveryForm from '../components/SagDeliveryForm';
import SagNav from '../components/SagNav';

const SagNew = () => (
  <div className="sag-view">
    <PageHeader title="Lançar entrega" description="Não gera nota nem mexe no estoque." actions={<Link className="btn btn-outline" to="/agua-e-gas/conferir"><ClipboardList size={16} /> Conferir entregas</Link>} />
    <Card className="sag-new"><SagDeliveryForm /></Card>
    <SagNav />
  </div>
);

export default SagNew;
