import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class ProtectedUsersService {
  constructor(private readonly db: SupabaseService) {}

  // Obtener todos los usuarios protegidos
  async getAllUsers(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('protected_users').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  // Obtener un usuario protegido por ID
  async getUserById(id: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_users')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  // Crear un nuevo usuario protegido
  async createUser(user: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_users')
      .insert(user)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  // Actualizar un usuario protegido por ID
  async updateUser(id: string, user: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_users')
      .update(user)
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  // Eliminar un usuario protegido por ID
  async deleteUser(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('protected_users')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);
  }
}
