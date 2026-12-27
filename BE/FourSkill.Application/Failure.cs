namespace FourSkill.Application;

public sealed class Failure(int status, string code, string message, string? field = null) : Exception(message)
{
    public int Status => status;
    public string Code => code;
    public string? Field => @field;
    public static Failure Invalid(string field) => new(422, "VALIDATION_FAILED", "Giá trị không hợp lệ.", field);
}

