import { useForm } from 'react-hook-form';

export function ContactForm() {
  const { register } = useForm();
  return (
    <form>
      <input name="name" placeholder="الاسم" />
      <input type="email" name="email" />
      <input type="tel" name="phone" />
      <input {...register('nationalId')} />
      <textarea name="message" />
      <button type="submit">إرسال</button>
    </form>
  );
}
