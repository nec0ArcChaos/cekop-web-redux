package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/term"

	"ceritakopi/server/internal/auth"
)

func createOwner(ctx context.Context, db *pgxpool.Pool) error {
	accounts := auth.NewService(db)
	owners, err := accounts.Owners(ctx)
	if err != nil {
		return err
	}
	if len(owners) > 0 {
		return fmt.Errorf("there is an owner already: %s", strings.Join(owners, ", "))
	}

	input := bufio.NewReader(os.Stdin)
	name, err := ask(input, "Name: ", auth.CheckName)
	if err != nil {
		return err
	}
	username, err := ask(input, "Username: ", auth.CheckUsername)
	if err != nil {
		return err
	}
	password, err := askPassword(input)
	if err != nil {
		return err
	}
	if err := accounts.CreateOwner(ctx, name, username, password); err != nil {
		return err
	}
	fmt.Printf("%s can now log in to the back office.\n", name)
	return nil
}

func resetOwnerPassword(ctx context.Context, db *pgxpool.Pool) error {
	accounts := auth.NewService(db)
	owners, err := accounts.Owners(ctx)
	if err != nil {
		return err
	}
	if len(owners) == 0 {
		return errors.New("there is no owner yet")
	}

	input := bufio.NewReader(os.Stdin)
	username := owners[0]
	if len(owners) > 1 {
		username, err = ask(input, fmt.Sprintf("Username (%s): ", strings.Join(owners, ", ")), func(answer string) error {
			if !slices.Contains(owners, answer) {
				return errors.New("choose one of the names between the brackets")
			}
			return nil
		})
		if err != nil {
			return err
		}
	}

	fmt.Printf("Choose a new password for %s.\n", username)
	password, err := askPassword(input)
	if err != nil {
		return err
	}
	if err := accounts.ResetOwnerPassword(ctx, username, password); err != nil {
		return err
	}
	fmt.Printf("The password of %s has been changed.\n", username)
	return nil
}

// ask repeats a question until the answer passes the check.
func ask(input *bufio.Reader, question string, check func(string) error) (string, error) {
	for {
		fmt.Print(question)
		line, err := input.ReadString('\n')
		if err != nil {
			return "", err
		}
		answer := strings.TrimSpace(line)
		if err := check(answer); err != nil {
			fmt.Println(err)
			continue
		}
		return answer, nil
	}
}

func askPassword(input *bufio.Reader) (string, error) {
	for {
		password, err := readHidden(input, "Password (stays hidden): ")
		if err != nil {
			return "", err
		}
		if err := auth.CheckPassword(password); err != nil {
			fmt.Println(err)
			continue
		}
		again, err := readHidden(input, "Password again: ")
		if err != nil {
			return "", err
		}
		if again != password {
			fmt.Println("the passwords are different")
			continue
		}
		return password, nil
	}
}

func readHidden(input *bufio.Reader, question string) (string, error) {
	fmt.Print(question)
	terminal := int(os.Stdin.Fd())
	if !term.IsTerminal(terminal) {
		line, err := input.ReadString('\n')
		return strings.TrimRight(line, "\r\n"), err
	}
	password, err := term.ReadPassword(terminal)
	fmt.Println()
	return string(password), err
}
